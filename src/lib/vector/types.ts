export type VectorNamespace = "news" | "factors";

export type VectorDocMeta = {
  kind: VectorNamespace;
  text: string;
  title?: string;
  url?: string;
  scope?: "domestic" | "overseas";
  source?: string;
  publishedAt?: string;
  indicatorId?: string;
  groupId?: string;
  status?: string;
};

export type VectorSearchHit = {
  id: string;
  score: number;
  namespace: VectorNamespace;
  text: string;
  title?: string;
  url?: string;
  scope?: "domestic" | "overseas";
  source?: string;
  publishedAt?: string;
  indicatorId?: string;
  groupId?: string;
  status?: string;
};
