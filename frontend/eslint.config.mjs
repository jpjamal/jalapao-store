// ESLint do Next 16 (spec 049): `next lint` saiu; a configuração é a da documentação oficial
// (nextjs.org/docs/app/api-reference/config/eslint), com as regras do Next, do React, dos hooks e do TypeScript.
import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
  ]),
])

export default eslintConfig
