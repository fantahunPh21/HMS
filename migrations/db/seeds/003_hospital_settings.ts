import type { Knex } from 'knex';
import { DEFAULT_HOSPITAL_SETTINGS } from '@hms/shared';

export async function seed(knex: Knex): Promise<void> {
  const existing = await knex('hospital_settings').first();
  if (!existing) {
    await knex('hospital_settings').insert({
      ...DEFAULT_HOSPITAL_SETTINGS,
      updated_at: new Date().toISOString(),
    });
    console.log('Seeded initial hospital settings');
  }
}
