import { Block, BlockType } from '../../../core/models/content';
import { IconName } from '../../../shared/components/icon/icons';

/** A block plus a stable key, so the editor keeps the same inputs (and focus) while blocks move. */
export interface EditorBlock {
  key: number;
  block: Block;
}

let nextKey = 1;
export function withKey(block: Block): EditorBlock {
  return { key: nextKey++, block };
}

export interface BlockKind {
  type: BlockType;
  label: string;
  icon: IconName;
  hint: string;
  create: () => Block;
}

/** Every block type, in the order the insert menu lists them. */
export const BLOCK_KINDS: BlockKind[] = [
  { type: 'paragraph', label: 'Paragraph', icon: 'pilcrow', hint: 'Body text', create: () => ({ type: 'paragraph', text: '' }) },
  { type: 'heading', label: 'Heading', icon: 'heading', hint: 'Section title, listed in the contents', create: () => ({ type: 'heading', level: 2, text: '' }) },
  { type: 'image', label: 'Image', icon: 'image', hint: 'One photo, column or full width', create: () => ({ type: 'image', image: { src: '', alt: '' } }) },
  { type: 'gallery', label: 'Gallery', icon: 'images', hint: 'Two or more photos', create: () => ({ type: 'gallery', images: [] }) },
  { type: 'video', label: 'Video', icon: 'video', hint: 'YouTube link or video file', create: () => ({ type: 'video', url: '', title: '' }) },
  { type: 'steps', label: 'Steps', icon: 'list-ordered', hint: 'Numbered how-to steps (HowTo rich result)', create: () => ({ type: 'steps', title: 'Step by step', steps: [{ title: '', text: '' }] }) },
  { type: 'callout', label: 'Callout', icon: 'lightbulb', hint: 'Tip, warning or note box', create: () => ({ type: 'callout', variant: 'tip', text: '' }) },
  { type: 'list', label: 'List', icon: 'list', hint: 'Bulleted or numbered list', create: () => ({ type: 'list', style: 'bullet', items: [''] }) },
  { type: 'checklist', label: 'Checklist', icon: 'square-check', hint: 'Tools and materials', create: () => ({ type: 'checklist', title: 'What you’ll need', items: [''] }) },
  { type: 'keyTakeaways', label: 'Key takeaways', icon: 'circle-check', hint: 'Summary box', create: () => ({ type: 'keyTakeaways', items: [''] }) },
  { type: 'quote', label: 'Quote', icon: 'quote', hint: 'Pull quote with source', create: () => ({ type: 'quote', text: '' }) },
  { type: 'table', label: 'Table', icon: 'table', hint: 'Comparison or specs', create: () => ({ type: 'table', headers: ['', ''], rows: [['', '']] }) },
  { type: 'prosCons', label: 'Pros & cons', icon: 'columns', hint: 'Two columns for reviews', create: () => ({ type: 'prosCons', pros: [''], cons: [''] }) },
  { type: 'faq', label: 'FAQ', icon: 'circle-help', hint: 'Questions and answers (FAQ rich result)', create: () => ({ type: 'faq', items: [{ question: '', answer: '' }] }) },
  { type: 'product', label: 'Product card', icon: 'shopping-bag', hint: 'Affiliate link: Amazon, AliExpress, eBay…', create: () => ({ type: 'product', name: '', url: '' }) },
  { type: 'code', label: 'Code', icon: 'code', hint: 'Code or config snippet', create: () => ({ type: 'code', code: '' }) },
  { type: 'divider', label: 'Divider', icon: 'minus', hint: 'A quiet break between sections', create: () => ({ type: 'divider' }) },
  { type: 'ad', label: 'Ad slot', icon: 'megaphone', hint: 'Place an in-article ad here (otherwise ads are placed automatically)', create: () => ({ type: 'ad' }) },
];

export const BLOCK_KIND: Record<BlockType, BlockKind> = Object.fromEntries(BLOCK_KINDS.map((k) => [k.type, k])) as Record<
  BlockType,
  BlockKind
>;
