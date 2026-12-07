export interface Category {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly childIds: string[];

  /** Only present when requested via `include: ['parent']`; null when the category has no parent */
  readonly parent?: Category | null;
  /** Only present when requested via `include: ['children']` */
  readonly children?: Category[];
}
