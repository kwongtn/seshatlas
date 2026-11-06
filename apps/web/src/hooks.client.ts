// Runs before any page module. Zod probes `new Function` while building schemas to decide whether to
// JIT its parsers; under our CSP that probe is a reported violation, so parse without JIT. This must
// run before @seshatlas/core's schemas are constructed, which is why it lives here and not in a layout.
import { z } from 'zod';

z.config({ jitless: true });
