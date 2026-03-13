export interface EmbeddingCandidateRow {
  person_id: string;
  person_image_id: string | null;
  similarity: number;
  full_name: string;
  nickname: string | null;
  storage_bucket: string | null;
  storage_path: string | null;
}

export interface AggregatedCandidate {
  person_id: string;
  full_name: string;
  nickname: string | null;
  thumbnail_bucket: string | null;
  thumbnail_path: string | null;
  score: number;
  top_scores: number[];
}

export function vectorToSqlLiteral(values: number[]) {
  return `[${values.map((value) => Number(value).toFixed(8)).join(",")}]`;
}

export function aggregateEmbeddingCandidates(rows: EmbeddingCandidateRow[]) {
  const grouped = new Map<string, AggregatedCandidate>();

  for (const row of rows) {
    const current = grouped.get(row.person_id);
    if (!current) {
      grouped.set(row.person_id, {
        person_id: row.person_id,
        full_name: row.full_name,
        nickname: row.nickname,
        thumbnail_bucket: row.storage_bucket,
        thumbnail_path: row.storage_path,
        score: row.similarity,
        top_scores: [row.similarity],
      });
      continue;
    }

    current.top_scores.push(row.similarity);
    current.top_scores.sort((left, right) => right - left);
    current.top_scores = current.top_scores.slice(0, 3);
    if (row.similarity > current.score) {
      current.thumbnail_bucket = row.storage_bucket;
      current.thumbnail_path = row.storage_path;
    }
    current.score = Number(
      (0.7 * current.top_scores[0] + 0.3 * (current.top_scores.reduce((sum, value) => sum + value, 0) / current.top_scores.length)).toFixed(6),
    );
  }

  return [...grouped.values()].sort((left, right) => right.score - left.score);
}
