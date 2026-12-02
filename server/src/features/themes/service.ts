import { query } from '../../db.ts';
import type { ThemeType } from '../../domain/enums.ts';

export type Theme = { id: string; name: string; type: ThemeType };

export async function listPresetThemes(): Promise<Theme[]> {
  const { rows } = await query<Theme>(
    "SELECT id, name, type FROM theme WHERE type = 'PRESET' ORDER BY id",
  );
  return rows;
}
