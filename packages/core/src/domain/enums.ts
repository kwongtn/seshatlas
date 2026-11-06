// Enumerations from SPEC §5, in one module so record modules can share them without import cycles.
import { z } from 'zod';

export const ReadingKind = z.enum(['reading', 'daily_draw', 'session']);
export const ReadingStatus = z.enum(['complete', 'incomplete']);
export const Privacy = z.enum(['private', 'client', 'shareable']);
export const PlacementRole = z.enum(['position', 'jumper', 'clarifier', 'significator', 'extra']);
export const AuthorType = z.enum(['human', 'llm']);
export const InterpretationChannel = z.enum(['manual', 'paste', 'mcp']);
export const InterpretationStatus = z.enum(['pending', 'accepted', 'rejected']);
export const HorizonKind = z.enum(['absolute', 'relative', 'open']);
export const PredictionStatus = z.enum([
  'open',
  'confirmed',
  'partly',
  'missed',
  'unclear',
  'withdrawn',
]);
export const FollowUpOutcome = z.enum(['happened', 'partly', 'did_not', 'unclear']);

export type ReadingKind = z.infer<typeof ReadingKind>;
export type ReadingStatus = z.infer<typeof ReadingStatus>;
export type Privacy = z.infer<typeof Privacy>;
export type PlacementRole = z.infer<typeof PlacementRole>;
export type AuthorType = z.infer<typeof AuthorType>;
export type InterpretationChannel = z.infer<typeof InterpretationChannel>;
export type InterpretationStatus = z.infer<typeof InterpretationStatus>;
export type HorizonKind = z.infer<typeof HorizonKind>;
export type PredictionStatus = z.infer<typeof PredictionStatus>;
export type FollowUpOutcome = z.infer<typeof FollowUpOutcome>;
