export type Category = "signal" | "concept" | "question" | "watch";

export const CATEGORIES: Category[] = ["signal", "concept", "question", "watch"];

export interface Project {
  slug: string;
  name: string;
  createdAt: number;
}

export interface Entry {
  id: string;
  project: string;
  category: Category;
  title: string;
  url: string;
  note: string;
  tags: string[];
  addedBy: string;
  createdAt: number;
}

export interface CanvasNode {
  id: string;
  type: "card" | "note";
  cardId?: string;
  x: number;
  y: number;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
}

export interface Canvas {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  notes: Record<string, { text: string }>;
  updatedAt: number;
}
