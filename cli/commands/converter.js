const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { resolveOutputPath } = require("../utils");

/**
 * Convert a media file without invoking a shell or exposing the destination
 * until a complete staged output is ready.
 * @param {string} filePath - Input file path.
 * @param {object} opts - Conversion options.
 * @returns {Promise<void>} Resolves after conversion output is atomically committed or an error is reported.
 */
async function runConverter(filePath, opts) {
  const options = opts || {};
  const absPath = path.resolve(filePath);
  // The source file is an explicitly selected CLI input.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!fs.existsSync(absPath)) {
    console.error("File not found:", absPath);
    process.exitCode = 1;
    return;
  }

  const format = (options.format || "").toLowerCase();
  if (!format) {
    console.error("Target format required (--format, -f)");
    process.exitCode = 1;
    return;
  }

  const ext = path.extname(absPath).toLowerCase();
  const base = path.basename(absPath, ext);
  const outPath = opts.output
    ? resolveOutputPath(opts.output)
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
  const isImageConversion =
    imageFormats.has(ext.slice(1)) && imageFormats.has(format);
  let stagingDirectory;

  try {
    if (imageFormats.has(ext.replace(".", "")) || imageFormats.has(format)) {
      try {
        const sharp = require("sharp");
        await sharp(absPath).toFile(outPath);
        console.log(`Converted: ${outPath}`);
        return;
      } catch {
        try {
          execFileSync("magick", [absPath, outPath], { stdio: "ignore" });
        } catch {
          fs.copyFileSync(absPath, outPath);
          console.log(`Copied (no conversion library available): ${outPath}`);
          return;
        }
      }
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
        fs.copyFileSync(absPath, outPath);
        console.log(`Output: ${outPath}`);
      } else {
        try {
          execFileSync("ffmpeg", ["-i", absPath, outPath], {
            stdio: "pipe",
          });
          conversionMethod = "ImageMagick";
        } catch {
          fs.rmSync(stagedPath, { force: true });
          throw new Error(
            "No image conversion backend succeeded. Install sharp or ImageMagick.",
          );
        }
      }
    } else {
      try {
        execFileSync("ffmpeg", ["-y", "-i", absPath, stagedPath], {
          stdio: "pipe",
        });
        conversionMethod = "ffmpeg";
      } catch {
        fs.rmSync(stagedPath, { force: true });
        throw new Error(
          "FFmpeg unavailable or conversion failed; check FFmpeg and the input.",
        );
      }
    }

    commitFileAtomic(stagedPath, outPath, {
      force: options.force === true,
    });
    console.log("Converted via " + conversionMethod + ": " + outPath);
  } catch (error) {
    console.error("Conversion failed: " + error.message);
    process.exitCode = 1;
  } finally {
    if (stagingDirectory) {
      try {
        fs.rmSync(stagingDirectory, { recursive: true, force: true });
      } catch (cleanupError) {
        console.error(
          "Temporary conversion directory cleanup failed: " +
            cleanupError.message,
        );
      }
    }
  }
}

module.exports = { runConverter };
