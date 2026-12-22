// ── CLI: Converter Command Tests ──
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

function loadCmd(mocks) {
  const src = fs.readFileSync(
    path.join(__dirname, "..", "commands", "converter.js"),
    "utf8",
  );
  const logLines = [];
  const errLines = [];
  const execCalls = [];
  const commitCalls = [];
  const mockFS = {
    existsSync: mocks.existsSync || (() => true),
    promises: {
      access: async (candidate) => {
        if (!(mocks.existsSync || (() => true))(candidate)) {
          const error = new Error("ENOENT");
          error.code = "ENOENT";
          throw error;
        }
      },
    },
    mkdtempSync: () => "/tmp/redosan-converter-stage",
    rmSync: (...args) => {
      if (mocks.rmSync) mocks.rmSync(...args);
    },
  };
  const mockCP = {
    execFileSync: mocks.execFileSync || (() => Buffer.from("")),
  };
  const mockSharp =
    mocks.sharp ||
    (() => {
      throw new Error("sharp module not found");
    });
  const mockConsole = {
    log: (...args) => logLines.push(args.join(" ")),
    error: (...args) => errLines.push(args.join(" ")),
  };
  const mockProcess = Object.assign({}, process, {
    exitCode: null,
  });
  const sandbox = Object.assign({}, globalThis, {
    require: (mod) => {
      if (mod === "node:path" || mod === "path") return path;
      if (mod === "node:fs" || mod === "fs") return mockFS;
      if (mod === "node:child_process" || mod === "child_process") {
        return mockCP;
      }
      if (mod === "../utils") return mockUtils;
      if (mod === "sharp") return mockSharp;
      return require(mod);
    },
    __dirname: path.resolve(__dirname, "..", "commands"),
    module: { exports: {} },
    exports: {},
    console: mockConsole,
    process: mockProcess,
  });
  vm.runInNewContext(src, sandbox, {
    filename: path.resolve(__dirname, "..", "commands", "converter.js"),
  });
  return {
    runConverter: sandbox.module.exports.runConverter,
    logLines,
    errLines,
    execCalls,
    commitCalls,
    exitCode: () => mockProcess.exitCode,
  };
}

describe("Converter Command — runConverter", () => {
  it("exits when the input file does not exist", async () => {
    const cmd = loadCmd({ existsSync: () => false });
    await cmd.runConverter("missing.jpg", { format: "png" });
    assert.equal(cmd.exitCode(), 1);
    assert.ok(cmd.errLines.some((line) => line.includes("File not found")));
  });

  it("exits when the target format is missing", async () => {
    const cmd = loadCmd({});
    await cmd.runConverter("input.jpg", {});
    assert.equal(cmd.exitCode(), 1);
    assert.ok(cmd.errLines.some((line) => line.includes("Target format")));
  });

  it(
    "uses the sharp CLI with an argument array and commits the staged output",
    async () => {
    const cmd = loadCmd({
      existsSync: (p) => {
        if (typeof p !== "string") return false;
        // Only the input file exists
        if (p.includes("test.jpg") || p === "test.jpg") return true;
        return false;
      },
      copyFileSync: (src, dst) => {
        copyCalled = true;
      },
      execFileSync: () => {
        throw new Error("command not found");
      },
      // sharp CLI bin not found, require('sharp') also fails
      sharp: () => {
        throw new Error("sharp module not found");
      },
    });
    await cmd.runConverter("input.jpg", {
      format: "webp",
      output: "/tmp/output.webp",
    });
    assert.equal(cmd.execCalls.length, 1);
    assert.ok(cmd.execCalls[0].command.includes("sharp"));
    assert.deepEqual(
      Array.from(cmd.execCalls[0].args).slice(0, 2),
      ["-i", path.resolve("input.jpg")],
    );
    assert.equal(cmd.commitCalls.length, 1);
    assert.equal(cmd.commitCalls[0].outputPath, "/tmp/output.webp");
    assert.equal(cmd.commitCalls[0].options.force, false);
  });

  it("uses the sharp package when the CLI binary is unavailable", async () => {
    let sharpOutput;
    const cmd = loadCmd({
      existsSync: (candidate) => candidate === path.resolve("input.jpg"),
      sharp: () => ({
        toFile: async (outputPath) => {
          sharpOutput = outputPath;
        },
      }),
    });

    await cmd.runConverter("test.jpg", { format: "webp" });

    assert.ok(
      cmd.logLines.some((l) => l.includes("Converted")),
      "Should log conversion success",
    );
    assert.equal(cmd.exitCode(), null);
  });

  it("should convert image via ImageMagick when sharp not available", async () => {
    const cmd = loadCmd({
      existsSync: (p) => {
        if (typeof p !== "string") return false;
        // Only the input file exists (sharp CLI bin does not exist)
        if (p.includes("test.jpg")) return true;
        return false;
      },
      sharp: () => {
        throw new Error("sharp not installed");
      },
      execFileSync: (file, args) => {
        assert.equal(file, "magick");
        assert.deepEqual(Array.from(args), [
          path.resolve("test.jpg"),
          path.resolve("test.png"),
        ]);
        return Buffer.from("ok");
      },
    });
    assert.ok(sharpOutput.endsWith("output.avif"));
    assert.equal(cmd.commitCalls[0].options.force, true);
    assert.equal(cmd.execCalls.length, 0);
  });

  it("should pass ImageMagick paths as separate arguments", async () => {
    let receivedArgs;
    const cmd = loadCmd({
      existsSync: (p) => typeof p === "string" && p.includes("input ;"),
      sharp: () => {
        throw new Error("sharp not installed");
      },
      execFileSync: (file, args) => {
        assert.equal(file, "magick");
        receivedArgs = Array.from(args);
        return Buffer.from("ok");
      },
    });

    await cmd.runConverter("input ; touch marker.jpg", {
      format: "png",
      output: "output ; touch marker.png",
    });
    assert.deepEqual(receivedArgs, [
      path.resolve("input ; touch marker.jpg"),
      path.resolve("output ; touch marker.png"),
    ]);
  });

  it("fails closed when no image conversion backend succeeds", async () => {
    const cmd = loadCmd({
      existsSync: (p) => {
        // ffmpeg.min.js does not exist
        return typeof p === "string" && p.includes("test.mp4");
      },
      execFileSync: (file, args) => {
        assert.equal(file, "ffmpeg");
        assert.deepEqual(Array.from(args), [
          "-i",
          path.resolve("test.mp4"),
          path.resolve("test.avi"),
        ]);
        return Buffer.from("ffmpeg success");
      },
    });
    await cmd.runConverter("input.jpg", {
      format: "png",
      output: "/tmp/output.png",
    });
    assert.equal(cmd.commitCalls.length, 0);
    assert.ok(
      cmd.errLines.some((line) => line.includes("No image conversion backend")),
    );
  });

  it("should copy non-image file when ffmpeg not available", async () => {
    let copyCalled = false;
    const cmd = loadCmd({
      existsSync: (p) => typeof p === "string" && p.includes("test.mp4"),
      copyFileSync: (src, dst) => {
        copyCalled = true;
      },
      execFileSync: () => {
        throw new Error("ffmpeg not found");
      },
    });
    assert.equal(cmd.execCalls[0].command, "ffmpeg");
    assert.deepEqual(
      Array.from(cmd.execCalls[0].args).slice(0, 3),
      ["-y", "-i", path.resolve("input.mp4")],
    );
    assert.equal(cmd.commitCalls.length, 1);
  });

  it("fails closed when FFmpeg conversion fails", async () => {
    const cmd = loadCmd({
      execFileSync: () => {
        throw new Error("ffmpeg unavailable");
      },
    });
    await cmd.runConverter("input.mp4", {
      format: "avi",
      output: "/tmp/output.avi",
    });
    assert.equal(cmd.commitCalls.length, 0);
    assert.ok(cmd.errLines.some((line) => line.includes("FFmpeg unavailable")));
  });

  it("passes shell metacharacters as literal input arguments", async () => {
    const maliciousName = 'input"; touch /tmp/redosan-shell-injection; ".jpg';
    const cmd = loadCmd({
      existsSync: (p) =>
        (typeof p === "string" && p.includes("test.jpg")) || false,
      copyFileSync: (src, dst) => {
        copyCalled = true;
      },
      sharp: () => {
        throw new Error("sharp fails");
      },
      execFileSync: () => {
        throw new Error("magick also fails");
      },
    });
    await cmd.runConverter(maliciousName, {
      format: "png",
      output: "/tmp/output.png",
    });
    assert.equal(cmd.execCalls[0].command, "magick");
    assert.equal(cmd.execCalls[0].args[0], path.resolve(maliciousName));
    assert.equal(cmd.execCalls[0].args.length, 2);
  });

  it("cleans its staging directory after a successful commit", async () => {
    const removed = [];
    const cmd = loadCmd({
      existsSync: (candidate) =>
        candidate === path.resolve("input.jpg") || candidate.includes("sharp"),
      rmSync: (...args) => removed.push(args),
    });
    await cmd.runConverter("input.jpg", {
      format: "webp",
      output: "/tmp/output.webp",
    });
    assert.equal(removed.length, 1);
    assert.equal(removed[0][1].recursive, true);
  });
});
