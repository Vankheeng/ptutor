export interface KbSection {
  heading: string;
  level: number;
  rawBody: string;
}

export function toPlainText(markdown: string): string {
  return markdown
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^[ \t]*[-*][ \t]+/gm, '• ');
}

export function fromPlainText(text: string): string {
  return text.replace(/^[ \t]*•[ \t]+/gm, '- ');
}

export function readSections(markdown: string): KbSection[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: KbSection[] = [];
  let heading = '';
  let level = 2;
  let body: string[] = [];
  const finish = () => {
    if (!heading && body.every((line) => !line.trim())) return;
    sections.push({ heading: heading || 'Nội dung chính', level, rawBody: body.join('\n').trim() });
    body = [];
  };

  for (const line of lines) {
    if (/^#\s+/.test(line)) continue;
    const match = /^(#{2,6})\s+(.+)$/.exec(line);
    if (match) {
      finish();
      heading = toPlainText(match[2]).trim();
      level = match[1].length;
    } else {
      body.push(line);
    }
  }
  finish();
  return sections.length ? sections : [{ heading: 'Nội dung chính', level: 2, rawBody: '' }];
}

export function writeSections(title: string, sections: KbSection[]): string {
  const body = sections.map((section) => {
    const heading = `${'#'.repeat(section.level)} ${section.heading.trim() || 'Mục mới'}`;
    return section.rawBody ? `${heading}\n\n${section.rawBody}` : heading;
  });
  return [`# ${title.trim() || 'Tài liệu'}`, ...body].join('\n\n');
}
