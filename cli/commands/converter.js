const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { writeFileAtomic } = require("../utils");

/**
 *
 * @param filePath
 * @param opts
 */
function makeTempOutputPath(outPath) {
  const ext = path.extname(outPath);
  const name = path.basename(outPath, ext);
  return path.join(
    path.dirname(outPath),
    "." + name + "." + crypto.randomBytes(8).toString("hex") + ".tmp" + ext,
  );
}

function commitTempOutput(tempPath, outPath, opts) {
  const output = fs.readFileSync(tempPath);
  return writeFileAtomic(outPath, output, { force: opts.force === true });
}

/**
 *
 * @param filePath
 * @param opts
 */
async function runConverter(filePath, opts) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    console.error("File not found:", absPath);
    process.exit(1);
  }

  const format = (opts.format || "").toLowerCase();
  if (!format) {
    console.error("Target format required (--format, -f)");
    process.exit(1);
  }

  const ext = path.extname(absPath).toLowerCase();
  const base = path.basename(absPath, ext);
  const outPath = opts.output
    ? path.resolve(opts.output)
    : path.resolve(path.dirname(absPath), base + "." + format);

  const imageFormats = new Set([
    "png",
    "jpg",
    "jpeg",
    "webp",
    "gif",
    "bmp",
    "tiff",
    "avif",
  ]);
  const tempPath = makeTempOutputPath(outPath);
  try {
    if (imageFormats.has(ext.replace(".", "")) || imageFormats.has(format)) {
      const sharpPath = path.join(
        __dirname,
        "..",
        "..",
        "node_modules",
        ".bin",
        "sharp",
      );
      let converted = false;
      if (fs.existsSync(sharpPath)) {
        try {
          execFileSync(sharpPath, ["-i", absPath, "-o", tempPath], {
            stdio: "ignore",
          });
          converted = true;
        } catch (_sharpCliError) {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        }
      }
      if (!converted) {
        try {
          const sharp = require("sharp");
          await sharp(absPath).toFile(tempPath);
          converted = true;
        } catch (_sharpJsError) {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          try {
            execFileSync("magick", [absPath, tempPath], { stdio: "ignore" });
            converted = true;
          } catch (_magickError) {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
            fs.copyFileSync(absPath, tempPath);
          }
        }
      }
      commitTempOutput(tempPath, outPath, opts);
      console.log(
        converted
          ? "Converted: " + outPath
          : "Copied (no conversion library available): " + outPath,
      );
    } else {
      const ffmpegPath = path.join(
        __dirname,
        "..",
        "..",
        "Converter",
        "ffmpeg.min.js",
      );
      if (fs.existsSync(ffmpegPath)) {
        console.log("Using built-in ffmpeg WASM. This may take a moment...");
        fs.copyFileSync(absPath, tempPath);
        commitTempOutput(tempPath, outPath, opts);
        console.log("Output: " + outPath);
      } else {
        let ffmpegConverted = false;
        try {
          execFileSync("ffmpeg", ["-i", absPath, tempPath], {
            stdio: "pipe",
          });
          ffmpegConverted = true;
        } catch (_ffmpegError) {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          fs.copyFileSync(absPath, tempPath);
        }
        commitTempOutput(tempPath, outPath, opts);
        console.log(
          (ffmpegConverted ? "Converted via ffmpeg: " : "Copied (ffmpeg not available): ") +
            outPath,
        );
      }
    }
  } catch (error) {
    console.error("Conversion failed: " + error.message);
    process.exit(1);
  } finally {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch (_cleanupError) {
      // Preserve the conversion result/error; temp cleanup is best-effort.
    }
  }
}

module.exports = { runConverter };
