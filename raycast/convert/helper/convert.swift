// What macOS itself can convert: images in and out, PDFs to images, images to a PDF, and simple text to a PDF.
// Built by raycast/install.sh into assets/convert-helper. Prints a result on stdout; errors go to stderr with exit 1.
import AppKit
import ImageIO
import PDFKit
import UniformTypeIdentifiers

struct Failure: Error { let message: String; init(_ m: String) { message = m } }

let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
func url(_ path: String) -> URL { URL(fileURLWithPath: path) }

/// The picture, the right way up (photos often store "rotate me" rather than rotated pixels).
func load(_ path: String) throws -> CGImage {
  if let src = CGImageSourceCreateWithURL(url(path) as CFURL, nil), CGImageSourceGetCount(src) > 0 {
    // An icon holds several sizes: take the largest.
    var best = CGImageSourceGetPrimaryImageIndex(src), width = 0
    if ["ico", "icns"].contains(url(path).pathExtension.lowercased()) {
      for i in 0..<CGImageSourceGetCount(src) {
        let p = CGImageSourceCopyPropertiesAtIndex(src, i, nil) as? [CFString: Any]
        let w = p?[kCGImagePropertyPixelWidth] as? Int ?? 0
        if w > width { width = w; best = i }
      }
    }
    let props = CGImageSourceCopyPropertiesAtIndex(src, best, nil) as? [CFString: Any] ?? [:]
    let turned = (props[kCGImagePropertyOrientation] as? Int ?? 1) != 1
    let size = max(props[kCGImagePropertyPixelWidth] as? Int ?? 0, props[kCGImagePropertyPixelHeight] as? Int ?? 0)
    if turned, size > 0 {
      let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: size,
      ]
      if let image = CGImageSourceCreateThumbnailAtIndex(src, best, options as CFDictionary) { return image }
    }
    if let image = CGImageSourceCreateImageAtIndex(src, best, nil) { return image }
  }
  // SVG: drawn at twice its size, and at least 1024 pixels across, so it stays sharp.
  if let image = NSImage(contentsOf: url(path)), image.size.width > 0, image.size.height > 0 {
    let scale = max(2, 1024 / max(image.size.width, image.size.height))
    let w = Int((image.size.width * scale).rounded()), h = Int((image.size.height * scale).rounded())
    let ctx = try canvas(w, h, alpha: true)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    image.draw(in: NSRect(x: 0, y: 0, width: w, height: h))
    if let out = ctx.makeImage() { return out }
  }
  throw Failure("Couldn't read this image.")
}

func canvas(_ w: Int, _ h: Int, alpha: Bool) throws -> CGContext {
  let info = alpha ? CGImageAlphaInfo.premultipliedLast.rawValue : CGImageAlphaInfo.noneSkipLast.rawValue
  guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: sRGB, bitmapInfo: info)
  else { throw Failure("This image is too large.") }
  ctx.interpolationQuality = .high
  return ctx
}

func hasAlpha(_ image: CGImage) -> Bool { ![.none, .noneSkipFirst, .noneSkipLast].contains(image.alphaInfo) }

/// See-through parts become white, for types that can't be see-through (they'd turn black).
func onWhite(_ image: CGImage) throws -> CGImage {
  if !hasAlpha(image) { return image }
  let ctx = try canvas(image.width, image.height, alpha: false), all = CGRect(x: 0, y: 0, width: image.width, height: image.height)
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  ctx.fill(all)
  ctx.draw(image, in: all)
  guard let out = ctx.makeImage() else { throw Failure("Couldn't convert this image.") }
  return out
}

let types: [String: String] = [
  "jpg": "public.jpeg", "png": "public.png", "heic": "public.heic", "avif": "public.avif", "tiff": "public.tiff",
  "gif": "com.compuserve.gif", "bmp": "com.microsoft.bmp",
]
let writable = Set(CGImageDestinationCopyTypeIdentifiers() as? [String] ?? [])

func save(_ image: CGImage, _ path: String, _ quality: Double) throws {
  let ext = url(path).pathExtension.lowercased()
  guard let type = types[ext], writable.contains(type) else { throw Failure("This Mac can't save \(ext.uppercased()) images.") }
  let picture = ["jpg", "bmp"].contains(ext) ? try onWhite(image) : image
  guard let out = CGImageDestinationCreateWithURL(url(path) as CFURL, type as CFString, 1, nil) else { throw Failure("Couldn't save here.") }
  CGImageDestinationAddImage(out, picture, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
  guard CGImageDestinationFinalize(out) else { throw Failure("Couldn't save as \(ext.uppercased()).") }
}

/// Photos go into a PDF as JPEGs: as raw pixels a phone photo makes a 30 MB page.
func forPDF(_ path: String) throws -> CGImage {
  let image = try load(path)
  if hasAlpha(image) || ["png", "gif", "bmp", "svg", "ico", "icns"].contains(url(path).pathExtension.lowercased()) { return image }
  let data = NSMutableData()
  guard let out = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil) else { return image }
  CGImageDestinationAddImage(out, image, [kCGImageDestinationLossyCompressionQuality: 0.92] as CFDictionary)
  guard CGImageDestinationFinalize(out), let src = CGImageSourceCreateWithData(data, nil), let small = CGImageSourceCreateImageAtIndex(src, 0, nil)
  else { return image }
  return small
}

func pdf(_ path: String) throws -> PDFDocument {
  guard let doc = PDFDocument(url: url(path)) else { throw Failure("Couldn't read this PDF.") }
  if doc.isLocked { throw Failure("This PDF has a password.") }
  if doc.pageCount == 0 { throw Failure("This PDF is empty.") }
  return doc
}

func main(_ a: [String]) throws {
  switch a.first {
  case "formats": // the image types this Mac can save
    print(types.filter { writable.contains($0.value) }.keys.sorted().joined(separator: " "))

  case "image" where a.count == 4: // in, out, quality
    try save(load(a[1]), a[2], (Double(a[3]) ?? 90) / 100)

  case "rgba" where a.count == 3: // in, out: raw pixels for the WebP encoder; prints "width height"
    let image = try load(a[1]), w = image.width, h = image.height
    let ctx = try canvas(w, h, alpha: true)
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    guard let base = ctx.data else { throw Failure("This image is too large.") }
    let p = base.bindMemory(to: UInt8.self, capacity: w * h * 4)
    if hasAlpha(image) { // the encoder wants plain colours, not ones already multiplied by their transparency
      for i in stride(from: 0, to: w * h * 4, by: 4) where p[i + 3] != 255 && p[i + 3] != 0 {
        let alpha = Int(p[i + 3])
        for k in 0..<3 { p[i + k] = UInt8(min(255, (Int(p[i + k]) * 255 + alpha / 2) / alpha)) }
      }
    }
    try Data(bytesNoCopy: base, count: w * h * 4, deallocator: .none).write(to: url(a[2]))
    print("\(w) \(h)")

  case "pages" where a.count == 2:
    print(try pdf(a[1]).pageCount)

  case "pdf-images" where a.count >= 4: // in, quality, one output per page
    let doc = try pdf(a[1]), outs = Array(a[3...])
    guard outs.count == doc.pageCount else { throw Failure("The PDF changed while it was converting.") }
    for (i, out) in outs.enumerated() {
      try autoreleasepool {
        guard let page = doc.page(at: i) else { throw Failure("Couldn't read page \(i + 1).") }
        let box = page.bounds(for: .cropBox), sideways = page.rotation % 180 != 0
        let pw = sideways ? box.height : box.width, ph = sideways ? box.width : box.height
        let scale = min(200.0 / 72, 10000 / max(pw, ph)) // 200 dots per inch: sharp on screen and in print
        let w = max(1, Int((pw * scale).rounded())), h = max(1, Int((ph * scale).rounded()))
        let ctx = try canvas(w, h, alpha: false)
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.scaleBy(x: scale, y: scale)
        page.draw(with: .cropBox, to: ctx)
        guard let image = ctx.makeImage() else { throw Failure("Couldn't draw page \(i + 1).") }
        try save(image, out, (Double(a[2]) ?? 90) / 100)
      }
    }

  case "images-pdf" where a.count >= 3: // out, one image per page
    guard let ctx = CGContext(url(a[1]) as CFURL, mediaBox: nil, nil) else { throw Failure("Couldn't save here.") }
    for path in a[2...] {
      try autoreleasepool {
        let image = try forPDF(path), w = Double(image.width), h = Double(image.height)
        let scale = min(1, 842 / max(w, h)) // each page is the picture's shape, no longer than an A4 page
        var page = CGRect(x: 0, y: 0, width: w * scale, height: h * scale)
        ctx.beginPage(mediaBox: &page)
        ctx.interpolationQuality = .high
        ctx.draw(image, in: page)
        ctx.endPage()
      }
    }
    ctx.closePDF()

  case "text-pdf" where a.count == 3: // in, out: for documents when there's no Word, Pages or LibreOffice
    let text = try NSMutableAttributedString(url: url(a[1]), options: [:], documentAttributes: nil)
    if url(a[1]).pathExtension.lowercased() == "txt" {
      text.addAttribute(.font, value: NSFont.systemFont(ofSize: 11), range: NSRange(location: 0, length: text.length))
    }
    text.addAttribute(.foregroundColor, value: NSColor.black, range: NSRange(location: 0, length: text.length))
    let info = NSPrintInfo()
    info.paperSize = NSSize(width: 595, height: 842)
    (info.topMargin, info.bottomMargin, info.leftMargin, info.rightMargin) = (56, 56, 56, 56)
    info.isHorizontallyCentered = false
    info.isVerticallyCentered = false
    info.jobDisposition = .save
    info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = url(a[2])
    let view = NSTextView(frame: NSRect(x: 0, y: 0, width: 595 - 112, height: 842 - 112))
    view.textStorage?.setAttributedString(text)
    view.sizeToFit()
    let job = NSPrintOperation(view: view, printInfo: info)
    job.showsPrintPanel = false
    job.showsProgressPanel = false
    guard job.run() else { throw Failure("Couldn't make the PDF.") }

  default:
    throw Failure("Unknown request.")
  }
}

do { try main(Array(CommandLine.arguments.dropFirst())) } catch {
  FileHandle.standardError.write(((error as? Failure)?.message ?? error.localizedDescription).data(using: .utf8)!)
  exit(1)
}
