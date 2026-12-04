// Verification of the helper binaries (sidecars) fetched or linked by pre_build.js.

import { createHash } from 'crypto'
import { createReadStream } from 'fs'
import fs from 'fs/promises'
import path from 'path'

export const BUN_VERSION = '1.3.10'

const bunUrl = (name) =>
	`https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/${name}.zip`

// zipSha256: matches SHASUMS256.txt published with the bun release.
// binSha256: the `bun` file inside that verified archive.
export const BUN_DARWIN = {
	aarch64: {
		url: bunUrl('bun-darwin-aarch64'),
		zipSha256: '82034e87c9d9b4398ea619aee2eed5d2a68c8157e9a6ae2d1052d84d533ccd8d',
		binSha256: '14b0008f960ea480de5d25df5ea0ada0fefa086a15e360ef2d305f44cae8f904',
	},
	x64: {
		url: bunUrl('bun-darwin-x64'),
		zipSha256: 'c1d90bf6140f20e572c473065dc6b37a4b036349b5e9e4133779cc642ad94323',
		binSha256: 'ae2663a7a5a43d0b5c0c043ca8a1b42c16568844fc77532e4ad7b7c77681b19f',
	},
}

export async function sha256File(file) {
	const hash = createHash('sha256')
	for await (const chunk of createReadStream(file)) {
		hash.update(chunk)
	}
	return hash.digest('hex')
}

export async function assertSha256(file, expected) {
	if (!expected) {
		throw new Error(`no pinned sha256 for ${file}`)
	}
	const actual = await sha256File(file)
	if (actual !== expected) {
		throw new Error(`sha256 mismatch for ${file}\n  expected ${expected}\n  actual   ${actual}`)
	}
}

// Linking the developer's own ffmpeg is for local development only: it is
// dynamically linked and must never end up in a distributed bundle.
export function allowSystemFfmpeg(env) {
	return env.AIDESKBOT_DEV_SYSTEM_FFMPEG === '1' && env.npm_lifecycle_event !== 'prebuild'
}

export async function linkSystemFfmpeg({ dir, arch, find }) {
	for (const name of ['ffmpeg', 'ffprobe']) {
		const source = await find(name)
		if (!source) {
			throw new Error(`${name} not found on PATH. Install it with: brew install ffmpeg`)
		}
		const destination = path.join(dir, `${name}-${arch}-apple-darwin`)
		const existing = await fs.lstat(destination).catch(() => null)
		if (existing && !existing.isSymbolicLink()) {
			throw new Error(`${destination} exists and is not a link; remove it and run again`)
		}
		await fs.rm(destination, { force: true })
		await fs.symlink(source, destination)
		console.log(`dev only: linked ${destination} -> ${source}`)
	}
}
