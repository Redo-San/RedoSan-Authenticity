const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { commitFileAtomic } = require("../utils");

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
  try {
    // The CLI intentionally validates a caller-selected local input path.
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- Input paths are explicit CLI arguments.
    await fs.promises.access(absPath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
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
  const outPath = options.output
    ? path.resolve(options.output)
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
    stagingDirectory = fs.mkdtempSync(
      path.join(path.dirname(outPath), ".redosan-convert-"),
    );
    const stagedPath = path.join(stagingDirectory, path.basename(outPath));
    let conversionMethod;

    if (isImageConversion) {
      const sharpPath = path.join(
        __dirname,
        "..",
        "..",
        "node_modules",
        ".bin",
        "sharp",
      );
      if (fs.existsSync(sharpPath)) {
        try {
          execFileSync(sharpPath, ["-i", absPath, "-o", stagedPath], {
            stdio: "ignore",
          });
          conversionMethod = "sharp CLI";
        } catch {
          fs.rmSync(stagedPath, { force: true });
        }
      }

      if (!conversionMethod) {
        try {
          const sharp = require("sharp");
          await sharp(absPath).toFile(stagedPath);
          conversionMethod = "sharp";
        } catch {
          fs.rmSync(stagedPath, { force: true });
        }
      }

      if (!conversionMethod) {
        try {
          execFileSync("magick", [absPath, stagedPath], {
            stdio: "ignore",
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
