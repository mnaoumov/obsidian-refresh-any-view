/**
 * @file
 *
 * Reads a note's own auto-refresh override from its frontmatter.
 *
 * Ported from `Dataview Toggle` (https://github.com/p1tt1/obsidian-dataview-toggle), `getFrontmatterOverride`
 * in `src/toggle.ts`, and generalized from its fixed `dataview-refresh` key to a configurable property name.
 *
 * MIT License
 *
 * Copyright (c) 2026 p1tt1
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * Reads the note-level auto-refresh override.
 *
 * @param frontmatter - The note's frontmatter, if it has any.
 * @param propertyName - The frontmatter property that holds the override. An empty name turns overrides off.
 * @returns `true` when the note asks to be auto refreshed, `false` when it asks not to be, and `null` when it
 * says nothing (no frontmatter, no property, or a value that is not a boolean).
 */
export function getNoteAutoRefreshOverride(frontmatter: null | Readonly<Record<string, unknown>> | undefined, propertyName: string): boolean | null {
  if (!propertyName || !frontmatter) {
    return null;
  }

  const value = frontmatter[propertyName];
  return typeof value === 'boolean' ? value : null;
}
