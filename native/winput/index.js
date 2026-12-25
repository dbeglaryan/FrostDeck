// ---------------------------------------------------------------------------
// FrostDeck native winput addon — JS entry with graceful fallback.
// ---------------------------------------------------------------------------
// Loads the compiled .node binary from whichever location exists:
//   1. build/Release/winput.node                 (local node-gyp build, dev)
//   2. bin/<platform>-<arch>-<abi>/winput.node   (prebuilt for this ABI)
//   3. any bin/*/winput.node                      (last resort: try each)
// If none load, expose a flag so callers fall back to the PowerShell impl.
// ---------------------------------------------------------------------------

'use strict'

const path = require('path')
const fs = require('fs')

let native = null
let loadError = null
let loadedFrom = null

/** Candidate binary paths, in priority order. */
function candidatePaths() {
  const candidates = []

  // 1. node-gyp default output (present after a local build).
  candidates.push(path.join(__dirname, 'build', 'Release', 'winput.node'))

  // 2. Prebuilt binary keyed by the exact runtime ABI. The folder is named
  //    <platform>-<arch>-<module ABI>, e.g. win32-x64-132.
  const abi = process.versions.modules
  candidates.push(
    path.join(__dirname, 'bin', `${process.platform}-${process.arch}-${abi}`, 'winput.node'),
  )

  // 3. Any other prebuilt under bin/ (ABI may differ; require() rejects a
  //    mismatch, so we try each and keep the first that loads).
  const binDir = path.join(__dirname, 'bin')
  try {
    for (const entry of fs.readdirSync(binDir)) {
      const candidate = path.join(binDir, entry, 'winput.node')
      if (!candidates.includes(candidate)) candidates.push(candidate)
    }
  } catch {
    // bin/ may not exist — ignore.
  }

  return candidates
}

for (const candidate of candidatePaths()) {
  try {
    if (!fs.existsSync(candidate)) continue
    native = require(candidate)
    loadedFrom = candidate
    loadError = null
    break
  } catch (err) {
    // Keep the most recent error for diagnostics; try the next candidate.
    loadError = err
    native = null
  }
}

module.exports = {
  available: native !== null,
  loadError,
  loadedFrom,
  native,
}
