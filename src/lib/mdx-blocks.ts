import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkMdx from 'remark-mdx';
import { ALLOWED_MDX_COMPONENTS } from './validator';
import type { TocHeading } from '@/lib/ui-types';

export type MdxBlock =
  | { type: 'heading'; depth: 2 | 3; id: string; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'blockquote'; text: string }
  | { type: 'component'; name: string; props: Record<string, string | number | string[]> };

interface AstNode {
  type: string;
  depth?: number;
  ordered?: boolean;
  name?: string | null;
  value?: string;
  attributes?: Array<{
    type: string;
    name?: string;
    value?: string | { type: string; value?: string } | null;
  }>;
  children?: AstNode[];
}

function extractPlainText(node: AstNode): string {
  if (typeof node.value === 'string') return node.value;
  if (!node.children) return '';
  return node.children.map(extractPlainText).join('');
}

function parseStaticAttr(raw: string): string | number | string[] | null {
  const trimmed = raw.trim();
  if (/^\d{4}$/.test(trimmed)) return Number(trimmed);
  const strMatch = trimmed.match(/^(['"])([^'"]+)\1$/);
  if (strMatch && strMatch[2] !== undefined) return strMatch[2];
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    const out: string[] = [];
    for (const part of inner.split(',')) {
      const m = part.trim().match(/^(['"])([^'"]+)\1$/);
      if (!m || m[2] === undefined) return null;
      out.push(m[2]);
    }
    return out;
  }
  return null;
}

/**
 * Safely parse validated MDX body into structured renderable blocks and TOC headings.
 * Only whitelisted MDX components are emitted; raw HTML/scripts/arbitrary JSX are dropped.
 */
export function parseMdxToBlocks(rawMdx: string): {
  blocks: MdxBlock[];
  headings: TocHeading[];
} {
  const tree = unified()
    .use(remarkParse)
    .use(remarkFrontmatter, ['yaml'])
    .use(remarkMdx)
    .parse(rawMdx) as unknown as AstNode;

  const blocks: MdxBlock[] = [];
  const headings: TocHeading[] = [];
  let h2Counter = 0;

  for (const child of tree.children ?? []) {
    if (child.type === 'yaml') continue;

    if (child.type === 'heading' && (child.depth === 2 || child.depth === 3)) {
      const text = extractPlainText(child).trim();
      if (!text) continue;
      if (child.depth === 2) {
        h2Counter++;
        const id = `sec-${h2Counter}`;
        blocks.push({ type: 'heading', depth: 2, id, text });
        headings.push({ id, label: text });
      } else {
        const id = `sub-${blocks.length + 1}`;
        blocks.push({ type: 'heading', depth: 3, id, text });
      }
    } else if (child.type === 'paragraph') {
      const text = extractPlainText(child).trim();
      if (text) blocks.push({ type: 'paragraph', text });
    } else if (child.type === 'list') {
      const items = (child.children ?? [])
        .map((li) => extractPlainText(li).trim())
        .filter(Boolean);
      if (items.length > 0) {
        blocks.push({ type: 'list', ordered: Boolean(child.ordered), items });
      }
    } else if (child.type === 'blockquote') {
      const text = extractPlainText(child).trim();
      if (text) blocks.push({ type: 'blockquote', text });
    } else if (child.type === 'mdxJsxFlowElement' && child.name && ALLOWED_MDX_COMPONENTS.has(child.name)) {
      const props: Record<string, string | number | string[]> = {};
      for (const attr of child.attributes ?? []) {
        if (!attr.name) continue;
        if (typeof attr.value === 'string') {
          props[attr.name] = attr.value;
        } else if (attr.value && typeof attr.value === 'object' && attr.value.value) {
          const parsed = parseStaticAttr(attr.value.value);
          if (parsed !== null) props[attr.name] = parsed;
        }
      }
      blocks.push({ type: 'component', name: child.name, props });
      if (child.name === 'ChapterHeading' && typeof props.id === 'string' && typeof props.title === 'string') {
        headings.push({
          id: props.id,
          number: typeof props.chapterNumber === 'string' ? props.chapterNumber : undefined,
          label: props.title,
        });
      }
    }
  }

  return { blocks, headings };
}
