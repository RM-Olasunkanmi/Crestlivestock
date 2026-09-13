import {afterEach,it,expect,vi} from 'vitest';
import {configuredDatabase} from '../src/server/database';
afterEach(()=>vi.unstubAllEnvs());
it('production refuses accidental PGlite deployment without explicit local test opt-in',()=>{
 vi.stubEnv('NODE_ENV','production');vi.stubEnv('DATABASE_DRIVER','pglite');vi.stubEnv('CREST_LOCAL_PRODUCTION_TEST','');
 expect(()=>configuredDatabase()).toThrow('Production requires PostgreSQL');
});
it('PostgreSQL requires separate migration credentials',()=>{
 vi.stubEnv('DATABASE_DRIVER','postgres');vi.stubEnv('MIGRATION_DATABASE_URL','');
 expect(()=>configuredDatabase(true)).toThrow('MIGRATION_DATABASE_URL');
});
