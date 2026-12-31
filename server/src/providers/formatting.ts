import { TextDocument } from "vscode-languageserver-textdocument";
import {
  FormattingOptions,
  Position,
  Range,
  TextEdit,
} from "vscode-languageserver/node";
import { getLines } from "../utils/document";

export class FormattingProvider {
  /**
   * Format a document according to specified options
   */
  public formatDocument(
    document: TextDocument,
    options: FormattingOptions,
  ): TextEdit[] {
    const lines = getLines(document);
    const edits: TextEdit[] = [];

    // Format settings
    const tabSize = options.tabSize || 2;
    const insertSpaces = options.insertSpaces !== false;
    const indentStr = insertSpaces ? " ".repeat(tabSize) : "\t";

    // Track current indentation level
    let indentLevel = 0;

    // Process each line
    for (let i = 0; i < lines.length; i++) {
      const originalLine = lines[i];
      const trimmedLine = originalLine.trim();

      // Handle empty lines
      if (trimmedLine === "") {
        edits.push(
          TextEdit.replace(
            this.createRange(i, 0, i, originalLine.length),
            trimmedLine,
          ),
        );
        continue;
      }

      // Handle comments - preserve indentation
      if (trimmedLine.startsWith("#")) {
        const formattedLine = indentStr.repeat(indentLevel) + trimmedLine;
        if (formattedLine !== originalLine) {
          edits.push(
            TextEdit.replace(
              this.createRange(i, 0, i, originalLine.length),
              formattedLine,
            ),
          );
        }
        continue;
      }

      // Handle closing braces - decrease indent before the line
      if (trimmedLine === "}") {
        indentLevel = Math.max(0, indentLevel - 1);
      }

      // Create formatted line with correct indentation
      const formattedLine = indentStr.repeat(indentLevel) + trimmedLine;

      // Only create an edit if the line actually changed
      if (formattedLine !== originalLine) {
        edits.push(
          TextEdit.replace(
            this.createRange(i, 0, i, originalLine.length),
            formattedLine,
          ),
        );
      }

      // Handle opening braces - increase indent after the line
      if (trimmedLine.endsWith("{")) {
        indentLevel++;
      }
    }

    return edits;
  }

  /**
   * Format a specific range within a document
   */
  public formatRange(
    document: TextDocument,
    range: Range,
    options: FormattingOptions,
  ): TextEdit[] {
    // Get the relevant line range
    const lines = getLines(document);
    const startLine = range.start.line;
    const endLine = range.end.line;

    // Format settings
    const tabSize = options.tabSize || 2;
    const insertSpaces = options.insertSpaces !== false;
    const indentStr = insertSpaces ? " ".repeat(tabSize) : "\t";

    // Determine the initial indent level by analyzing prior lines
    let indentLevel = 0;
    for (let i = 0; i < startLine; i++) {
      const line = lines[i].trim();
      if (line.endsWith("{")) {
        indentLevel++;
      } else if (line === "}") {
        indentLevel = Math.max(0, indentLevel - 1);
      }
    }

    // Format the selected lines
    const edits: TextEdit[] = [];

    for (let i = startLine; i <= endLine; i++) {
      const originalLine = lines[i];
      const trimmedLine = originalLine.trim();

      // Handle empty lines
      if (trimmedLine === "") {
        edits.push(
          TextEdit.replace(
            this.createRange(i, 0, i, originalLine.length),
            trimmedLine,
          ),
        );
        continue;
      }

      // Handle comments - preserve indentation
      if (trimmedLine.startsWith("#")) {
        const formattedLine = indentStr.repeat(indentLevel) + trimmedLine;
        if (formattedLine !== originalLine) {
          edits.push(
            TextEdit.replace(
              this.createRange(i, 0, i, originalLine.length),
              formattedLine,
            ),
          );
        }
        continue;
      }

      // Handle closing braces - decrease indent before the line
      if (trimmedLine === "}") {
        indentLevel = Math.max(0, indentLevel - 1);
      }

      // Create formatted line with correct indentation
      const formattedLine = indentStr.repeat(indentLevel) + trimmedLine;

      // Only create an edit if the line actually changed
      if (formattedLine !== originalLine) {
        edits.push(
          TextEdit.replace(
            this.createRange(i, 0, i, originalLine.length),
            formattedLine,
          ),
        );
      }

      // Handle opening braces - increase indent after the line
      if (trimmedLine.endsWith("{")) {
        indentLevel++;
      }
    }

    return edits;
  }

  /**
   * Format on-type (usually just handles automatic indentation)
   */
  public formatOnType(
    document: TextDocument,
    position: Position,
    ch: string,
    options: FormattingOptions,
  ): TextEdit[] {
    // Only format after typing special characters
    if (ch !== "{" && ch !== "}" && ch !== "\n") {
      return [];
    }

    const lines = getLines(document);
    const edits: TextEdit[] = [];

    // Format settings
    const tabSize = options.tabSize || 2;
    const insertSpaces = options.insertSpaces !== false;
    const indentStr = insertSpaces ? " ".repeat(tabSize) : "\t";

    // Handle newline - auto-indent the next line
    if (ch === "\n") {
      // Get the current line (after the newline)
      const currentLine = lines[position.line];
      const trimmedCurrentLine = currentLine.trim();

      // Get the previous line (before the newline)
      const previousLine = lines[position.line - 1];
      const trimmedPrevLine = previousLine.trim();

      // Calculate the indent level
      let indentLevel = this.getIndentLevel(previousLine, tabSize);

      // If the previous line ends with a brace, increase indentation
      if (trimmedPrevLine.endsWith("{")) {
        indentLevel++;
      }

      // If the current line is a closing brace, decrease indentation
      if (trimmedCurrentLine === "}") {
        indentLevel = Math.max(0, indentLevel - 1);
      }

      // Create the formatted line
      const formattedLine = indentStr.repeat(indentLevel) + trimmedCurrentLine;

      // Only create an edit if the line actually changed
      if (formattedLine !== currentLine) {
        edits.push(
          TextEdit.replace(
            this.createRange(
              position.line,
              0,
              position.line,
              currentLine.length,
            ),
            formattedLine,
          ),
        );
      }
    }

    // Handle typing a closing brace - auto-correct indentation
    if (ch === "}") {
      const currentLine = lines[position.line];
      const trimmedCurrentLine = currentLine.trim();

      // If the line is just a closing brace, adjust its indentation
      if (trimmedCurrentLine === "}") {
        // Find matching opening brace to determine correct indentation
        let openBraces = 0;
        let matchingIndentLevel = 0;

        for (let i = position.line - 1; i >= 0; i--) {
          const line = lines[i].trim();

          if (line.endsWith("{")) {
            if (openBraces === 0) {
              // Found the matching opening brace
              matchingIndentLevel = this.getIndentLevel(lines[i], tabSize);
              break;
            }
            openBraces--;
          } else if (line === "}") {
            openBraces++;
          }
        }

        // Create the formatted line
        const formattedLine =
          indentStr.repeat(matchingIndentLevel) + trimmedCurrentLine;

        // Only create an edit if the line actually changed
        if (formattedLine !== currentLine) {
          edits.push(
            TextEdit.replace(
              this.createRange(
                position.line,
                0,
                position.line,
                currentLine.length,
              ),
              formattedLine,
            ),
          );
        }
      }
    }

    return edits;
  }

  /**
   * Helper method to create a Range
   */
  private createRange(
    startLine: number,
    startChar: number,
    endLine: number,
    endChar: number,
  ): Range {
    return Range.create(
      Position.create(startLine, startChar),
      Position.create(endLine, endChar),
    );
  }

  /**
   * Calculate indent level based on the indentation of a line
   */
  private getIndentLevel(line: string, tabSize: number): number {
    const leadingSpaces = line.length - line.trimStart().length;

    // If using tabs
    if (line.startsWith("\t")) {
      return leadingSpaces; // Each tab is one indent level
    }

    // If using spaces
    return Math.floor(leadingSpaces / tabSize);
  }

  /**
   * Enhanced formatter that also aligns common LookML patterns
   */
  public enhancedFormatting(
    document: TextDocument,
    options: FormattingOptions,
  ): TextEdit[] {
    const lines = getLines(document);
    const formatted = lines.slice();
    const eol = document.getText().includes("\r\n") ? "\r\n" : "\n";
    const indentStr =
      options.insertSpaces === false ? "\t" : " ".repeat(options.tabSize || 2);

    // Start with the structural indentation, even when the old tab size differs.
    for (const edit of this.formatDocument(document, options)) {
      formatted[edit.range.start.line] = edit.newText;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = formatted[i];
      const trimmed = line.trimStart();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const indent = line.slice(0, line.length - trimmed.length);
      const array = /^(\w+)\s*:\s*\[(.*)$/.exec(trimmed);

      if (array) {
        const prefix = indent + array[1] + ": [";
        const rest = array[2];
        if (!rest.includes("]")) {
          // The first and last lines can also contain items or comments.
          formatted[i] = prefix + rest;
          while (++i < lines.length) {
            const item = lines[i].trim();
            if (!item) continue;
            formatted[i] =
              indent + (item.startsWith("]") ? "" : indentStr) + item;
            if (!item.startsWith("#") && item.includes("]")) break;
          }
          continue;
        }

        // Only split simple lists. Commas inside strings are not separators.
        const list = /^([^\[\]"'#]*)\](\s*(?:#.*)?)$/.exec(rest);
        if (!list) continue;
        const items = list[1].split(",").map((item) => item.trim());
        const suffix = "]" + list[2];
        const singleLine = prefix + items.join(", ") + suffix;
        if (singleLine.length > 80 && items.every(Boolean)) {
          // Replace only the source line. Later lines belong to other fields.
          formatted[i] = [
            prefix,
            indent + indentStr + items.join("," + eol + indent + indentStr),
            indent + suffix,
          ].join(eol);
        } else {
          formatted[i] = singleLine;
        }
        continue;
      }

      const colonIndex = trimmed.indexOf(":");
      if (colonIndex !== -1) {
        const name = trimmed.substring(0, colonIndex).trim();
        const value = trimmed.substring(colonIndex + 1).trim();
        formatted[i] = indent + name + ": " + value;
      } else if (trimmed.endsWith("{")) {
        formatted[i] = indent + trimmed.slice(0, -1).trim() + " {";
      }
    }

    const edits: TextEdit[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (formatted[i] !== lines[i]) {
        edits.push(
          TextEdit.replace(
            this.createRange(i, 0, i, lines[i].length),
            formatted[i],
          ),
        );
      }
    }
    return edits;
  }
}
