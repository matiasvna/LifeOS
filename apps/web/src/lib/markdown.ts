/**
 * Lightweight, safe Markdown-to-HTML renderer for notes and task descriptions.
 * Escapes HTML entities first so no raw script injection is possible.
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInline(line: string): string {
  return line
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
}

export function renderMarkdown(source: string): string {
  const escaped = escapeHtml(source || '');
  const lines = escaped.split(/\r?\n/);
  const html: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      closeList();
      continue;
    }

    if (line.startsWith('### ')) {
      closeList();
      html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith('## ')) {
      closeList();
      html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith('# ')) {
      closeList();
      html.push(`<h1>${formatInline(line.slice(2))}</h1>`);
      continue;
    }
    if (line.startsWith('&gt; ')) {
      closeList();
      html.push(`<blockquote>${formatInline(line.slice(5))}</blockquote>`);
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      const itemText = line.slice(2);
      if (itemText.startsWith('[x] ') || itemText.startsWith('[X] ')) {
        html.push(
          `<li class="list-none flex items-center gap-2"><span class="text-emerald-400">✓</span><span class="line-through text-slate-400">${formatInline(itemText.slice(4))}</span></li>`
        );
      } else if (itemText.startsWith('[ ] ')) {
        html.push(
          `<li class="list-none flex items-center gap-2"><span class="text-slate-500">○</span><span>${formatInline(itemText.slice(4))}</span></li>`
        );
      } else {
        html.push(`<li>${formatInline(itemText)}</li>`);
      }
      continue;
    }

    closeList();
    html.push(`<p>${formatInline(line)}</p>`);
  }

  closeList();
  return html.join('\n');
}
