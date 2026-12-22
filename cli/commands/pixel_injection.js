// ── CLI: Pixel Injection Command ──
// Advanced watermark algorithms via WatermarkCore

const { createCanvas, loadImage, ImageData } = require("canvas");
const path = require("node:path");
const fs = require("node:fs");
const {
  readFileBytes,
  validateFile,
  stripC2PA,
  resolveOutputPath,
} = require("../utils");

// Patch browser APIs
const mockDocument = {
  createElement: (tag) => {
    const { createCanvas } = require("canvas");
    if (tag === "canvas") return createCanvas(1, 1);
    throw new Error(`createElement('${tag}') not supported`);
  },
  addEventListener: () => {},
  getElementById: () => null,
};
globalThis.document = mockDocument;
if (globalThis.ImageData === undefined) globalThis.ImageData = ImageData;
if (globalThis.window === undefined) globalThis.window = globalThis;

const vm = require("node:vm");
const advancedSrc = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "..",
    "Pixel_Injection",
    "watermark_core_advanced.js",
  ),
  "utf8",
);
vm.runInThisContext(advancedSrc, { filename: "watermark_core_advanced.js" });
const transformsSrc = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "..",
    "Pixel_Injection",
    "watermark_core_transforms.js",
  ),
  "utf8",
);
vm.runInThisContext(transformsSrc, {
  filename: "watermark_core_transforms.js",
});
const algorithmsSrc = fs.readFileSync(
  path.join(
    __dirname,
    "..",
    "..",
    "Pixel_Injection",
    "watermark_core_algorithms.js",
  ),
  "utf8",
);
vm.runInThisContext(algorithmsSrc, {
  filename: "watermark_core_algorithms.js",
});

let core = null;
try {
  core = new globalThis.WatermarkCore();
} catch {}

/**
 * Execute a pixel-watermark embed or extract operation.
 * @param {string} mode - Requested operation, either embed or extract.
 * @param {object} opts - Validated CLI options for image, algorithm, and output.
 * @returns {Promise<void>} Resolves after the selected operation completes.
 */
async function runPixelInjection(mode, opts) {
  if (!core) {
    console.error("WatermarkCore not available");
    process.exit(1);
  }
  if (globalThis.document === undefined) globalThis.document = mockDocument;

  const imageFile = opts.image;
  if (!imageFile) {
    console.error("--image (-i) required");
    process.exit(1);
  }
  const absPath = path.resolve(imageFile);
  const allowDangerous =
    opts.allowDangerous || process.argv.includes("--allow-dangerous");
  try {
    validateFile(absPath, { allowDangerous });
  } catch (error) {
    console.error(`Validation failed: ${error.message}`);
    if (error.message.includes("Blocked dangerous file type"))
      console.error("Use --allow-dangerous to bypass");
    process.exit(1);
  }
  if (opts.secret) {
    try {
      validateFile(path.resolve(opts.secret), { allowDangerous });
    } catch (error) {
      console.error(`Validation failed for secret: ${error.message}`);
      process.exit(1);
    }
  }
  const algoName = (opts.algo || "dct").toLowerCase();
  const password = opts.password || "";

  const embedAlgorithms = new Map(Object.entries(core.algorithms || {}));
  const embedAlgorithm = embedAlgorithms.get(algoName);
  if (typeof embedAlgorithm !== "function") {
    console.error(`Unknown algorithm: ${algoName}`);
    console.error("Available: " + Object.keys(core.algorithms || {}).join(", "));
    process.exit(1);
  }

  // Strip c2pa chunks if present (canvas loadImage can't handle them)
  const rawBuf = readFileBytes(absPath);
  const cleanBuf = stripC2PA(rawBuf);
  const img = await loadImage(cleanBuf);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, img.width, img.height);

  if (mode === "embed") {
    const secretFile = opts.secret;
    const outputFile = opts.output;
    if (!outputFile) {
      console.error("--output (-o) required");
      process.exit(1);
    }
    const message = secretFile
      ? new TextDecoder("utf-8", { fatal: false }).decode(
          readFileBytes(secretFile),
        )
      : "RedoSanPixelInjection";
    const result = embedAlgorithm(imageData, message, password, {});
    ctx.putImageData(result, 0, 0);
    const outputPath = resolveOutputPath(outputFile);
    // outputPath was validated by resolveOutputPath before writing.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    fs.writeFileSync(outputPath, canvas.toBuffer("image/png"));
    console.log(
      `Pixel injection (${algoName}): message embedded (${message.length} chars)`,
    );
    console.log(`Output: ${outputPath}`);
  } else if (mode === "extract") {
    const outputFile = opts.output;
    const extractMap = new Map([
      ["enhanced_lsb", "extractEnhancedLSB"],
      ["adaptive_lsb", "extractLSB"],
      ["multi_channel_lsb", "extractMultiChannelLSB"],
      ["random_lsb", "extractRandomLSB"],
      ["dct", "extractDCT"],
      ["dwt", "extractDWT"],
      ["dft", "extractDFT"],
      ["hybrid_dct_dwt", "extractDCT"],
      ["vine", "extractVINE"],
      ["pixel_seal", "extractPixelSeal"],
      ["nullguard", "extractNullGuard"],
      ["shallow_diffuse", "extractShallowDiffuse"],
      ["diffusion_based", "extractLSB"],
      ["imagewmark", "extractImageWMark"],
      ["meta_seal", "extractMetaSeal"],
      ["stardustmark", "extractLSB"],
      ["invisimark", "extractLSB"],
      ["elevenlikes", "extractLSB"],
    ]);
    const method = extractMap.get(algoName) || "extractLSB";
    const extractAlgorithm = new Map(Object.entries(core)).get(method);
    let result;
    if (typeof extractAlgorithm === "function") {
      result = extractAlgorithm(imageData, password);
    } else if (typeof core.detection?.blind_decoding === "function") {
      result = core.detection.blind_decoding(imageData, algoName, { password });
    } else {
      result = null;
    }

    if (result && result !== "No readable message found") {
      const buf = Buffer.from(result, "utf-8");
      if (outputFile) {
        let finalPath = resolveOutputPath(outputFile);
        // The output may be an existing directory chosen by the user.
        // eslint-disable-next-line security/detect-non-literal-fs-filename
        const stats = fs.existsSync(finalPath) ? fs.statSync(finalPath) : null;
        if (stats?.isDirectory()) {
          finalPath = path.join(finalPath, `extracted_${Date.now()}.txt`);
        }
        // finalPath was validated by resolveOutputPath before writing.
        // eslint-disable-next-line security/detect-non-literal-fs-filename
        fs.writeFileSync(finalPath, buf);
        console.log(`✓ Extracted (${result.length} chars): ${finalPath}`);
      } else {
        console.log(`✓ Extracted: ${result}`);
      }
    } else {
      console.log("✗ No watermark found with any algorithm.");
      process.exit(1);
    }
  }
}

module.exports = { runPixelInjection };
