import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  // the appraisal booklet pages are read from disk by the PDF route
  outputFileTracingIncludes: { '/api/appraisal': ['./assets/appraisal/**'] },
};

export default config;
