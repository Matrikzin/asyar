import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Line-ending guard for the diagnostic-kind generator.
//
// The generator harvests kind strings out of `error.rs` and `search_engine/mod.rs`
// by matching the whole `fn kind(&self)` block, then `continue`s when the match
// fails. That failure is silent: no error, no exit code — the kinds simply never
// land in `kinds.ts`, and the mismatch only surfaces later as a diagnostics gap.
//
// The repo checks Rust sources out with CRLF on Windows (`core.autocrlf`), so a
// pattern anchored on a bare `\n` matches nothing on a Windows clone while
// looking perfectly healthy on CI. This asserts the pattern tolerates both
// endings, against the literal lifted from the generator itself rather than a
// copy that can drift out of sync.

const __dirname = dirname(fileURLToPath(import.meta.url));
const GENERATOR = resolve(__dirname, 'generate-diagnostic-kinds.mjs');

function kindBlockPattern() {
  const source = readFileSync(GENERATOR, 'utf8');
  const literal = source.match(/text\.match\((\/.*\/)\)/)?.[1];
  if (!literal) {
    throw new Error('Could not find the kind-block pattern in generate-diagnostic-kinds.mjs');
  }
  return new RegExp(literal.slice(1, -1));
}

const RUST_BLOCK_LF = [
  'impl AsyarError {',
  "    fn kind(&self) -> &'static str {",
  '        match self {',
  '            Self::Io(_) => "io_error",',
  '            Self::Parse(_) => "parse_error",',
  '        }',
  '    }',
  '}',
].join('\n');

describe('generate-diagnostic-kinds kind-block pattern', () => {
  it('matches a kind block with LF endings', () => {
    expect(kindBlockPattern().test(RUST_BLOCK_LF)).toBe(true);
  });

  it('matches a kind block with CRLF endings', () => {
    const crlf = RUST_BLOCK_LF.replace(/\n/g, '\r\n');

    expect(kindBlockPattern().test(crlf)).toBe(true);
  });

  it('harvests every kind in the block regardless of line endings', () => {
    const kindRegex = /=>\s*"([a-z][a-z0-9_]*)"/g;

    for (const text of [RUST_BLOCK_LF, RUST_BLOCK_LF.replace(/\n/g, '\r\n')]) {
      const block = text.match(kindBlockPattern());
      const kinds = [...block[0].matchAll(kindRegex)].map((m) => m[1]);

      expect(kinds).toEqual(['io_error', 'parse_error']);
    }
  });
});
