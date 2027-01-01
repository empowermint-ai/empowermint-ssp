// Draws each page of the book PDF as a picture, exactly as printed, and records where the
// lines of text sit (positions only) so that highlights can follow them.
// Usage: swift scripts/book/render.swift <book.pdf> <output folder>
import AppKit
import PDFKit

let args = CommandLine.arguments
let doc = PDFDocument(url: URL(fileURLWithPath: args[1]))!
let out = args[2]
let width = 1400

for i in 0..<doc.pageCount {
  let page = doc.page(at: i)!
  let box = page.bounds(for: .cropBox)
  let scale = CGFloat(width) / box.width
  let height = Int((box.height * scale).rounded())
  let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.scaleBy(x: scale, y: scale)
  page.draw(with: .cropBox, to: ctx)

  let name = String(format: "%@/%03d", out, i + 1)
  let png = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
  try! png.write(to: URL(fileURLWithPath: name + ".png"))

  var lines: [[Double]] = []
  for line in page.selection(for: box)?.selectionsByLine() ?? [] {
    if (line.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { continue }
    let r = line.bounds(for: page)
    let values = [(r.minX - box.minX) / box.width, (box.maxY - r.maxY) / box.height, r.width / box.width, r.height / box.height]
    lines.append(values.map { (Double($0) * 10000).rounded() / 10000 })
  }
  try! JSONSerialization.data(withJSONObject: lines).write(to: URL(fileURLWithPath: name + ".json"))
}
print("rendered \(doc.pageCount) pages")
