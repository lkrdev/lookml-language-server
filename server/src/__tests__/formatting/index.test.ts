import { TextDocument } from 'vscode-languageserver-textdocument';
import { FormattingOptions } from 'vscode-languageserver/node';
import { FormattingProvider } from '../../providers/formatting';

describe('FormattingProvider', () => {
  let formattingProvider: FormattingProvider;

  beforeEach(() => {
    formattingProvider = new FormattingProvider();
  });

  function createDocument(content: string): TextDocument {
    return TextDocument.create('file://test.lkml', 'lookml', 1, content);
  }

  function format(content: string, options: FormattingOptions): string {
    const document = createDocument(content);
    const edits = formattingProvider.enhancedFormatting(document, options);
    return TextDocument.applyEdits(document, edits);
  }

  test('uses the new indentation when formatting a two-space view with four spaces', () => {
    const options = { tabSize: 4, insertSpaces: true };
    const content = `view: users {
  drill_fields: [id]
  dimension: id {
    type: number
  }
}`;
    const expected = `view: users {
    drill_fields: [id]
    dimension: id {
        type: number
    }
}`;
    expect(format(content, options)).toBe(expected);
    expect(format(expected, options)).toBe(expected);
  });

  test.each(['\n', '\r\n'])('wraps a long array without replacing later lines (%j)', eol => {
    const options = { tabSize: 4, insertSpaces: true };
    const fields = [
      'first_name', 'last_name', 'created_date',
      'department', 'billing_country', 'shipping_country',
    ];
    const content = [
      'view: users {',
      `  drill_fields: [${fields.join(', ')}] # details`,
      '  dimension: city {',
      '    type: string',
      '  }',
      '}',
    ].join(eol);
    const expected = [
      'view: users {',
      '    drill_fields: [',
      '        ' + fields.join(',' + eol + '        '),
      '    ] # details',
      '    dimension: city {',
      '        type: string',
      '    }',
      '}',
    ].join(eol);
    expect(format(content, options)).toBe(expected);
    expect(format(expected, options)).toBe(expected);
  });

  test('keeps items on the opening and closing lines of a multi-line array', () => {
    const options = { tabSize: 4, insertSpaces: false };
    const content = 'view: users {\n  drill_fields: [id,\n    name,\n    city] # details\n}';
    const expected = 'view: users {\n\tdrill_fields: [id,\n\t\tname,\n\t\tcity] # details\n}';
    expect(format(content, options)).toBe(expected);
    expect(format(expected, options)).toBe(expected);
  });

  test('does not split quoted values or bracket expressions in SQL', () => {
    const options = { tabSize: 2, insertSpaces: true };
    const content = `view: users {
  suggestions: ["London, UK", "Paris, France", "Berlin, Germany", "Barcelona, Spain"]
  dimension: city {
    sql: \${TABLE}.addresses[0].city ;;
  }
}`;
    expect(format(content, options)).toBe(content);
  });

  test('should not change already correct comment indentation', () => {
    const content = `
view: test {
  # This is a comment
  label: "Test"
}
`;
    const document = createDocument(content);
    const options: FormattingOptions = {
      tabSize: 2,
      insertSpaces: true,
    };

    const edits = formattingProvider.formatDocument(document, options);

    const commentEdit = edits.find(e => e.range.start.line === 2);

    // Expect no changes for an already correctly formatted line.
    // The buggy behavior was to remove indentation, which would create an edit.
    expect(commentEdit).toBeUndefined();
  });

  test('should indent comments correctly when input is unindented', () => {
     const content = `
view: test {
# This is a comment
  label: "Test"
}
`;
    const document = createDocument(content);
    const options: FormattingOptions = {
      tabSize: 2,
      insertSpaces: true,
    };

    const edits = formattingProvider.formatDocument(document, options);
    const commentEdit = edits.find(e => e.range.start.line === 2);

    // We expect it to add indentation
    expect(commentEdit).toBeDefined();
    expect(commentEdit?.newText).toBe('  # This is a comment');
  });

  test('should respect tabSize option', () => {
    const content = `
view: test {
label: "Test"
}
`;
    const document = createDocument(content);
    const options: FormattingOptions = {
      tabSize: 4,
      insertSpaces: true,
    };

    const edits = formattingProvider.formatDocument(document, options);
    const labelEdit = edits.find(e => e.range.start.line === 2);

    expect(labelEdit).toBeDefined();
    // Should have 4 spaces
    expect(labelEdit?.newText).toBe('    label: "Test"');
  });
});
