/*
 * Grove ESM adapter for the shared zero-dependency biome table.
 * Loads fieldwork-biomes.js (UMD, also CommonJS) and re-exports it for the
 * browser modules and Node tests.
 */
import '../fieldwork-biomes.js';

const B = globalThis.FieldworkBiomes;
if (!B) throw new Error('Fieldwork biomes module failed to load');

export const BIOME_IDS = B.BIOME_IDS;
export const DEFAULT_BIOME = B.DEFAULT_BIOME;
export const BIOMES = B.BIOMES;
export const GROUND_SPECIES = B.GROUND_SPECIES;
export const getBiome = B.getBiome;
export const normalizeBiome = B.normalizeBiome;
export const biomeIndex = B.biomeIndex;
export const biomeAt = B.biomeAt;
export const blendBiomeColor = B.blendBiomeColor;
export const frostWeight = B.frostWeight;
export const materialSpecFor = B.materialSpecFor;
export const isLowLight = B.isLowLight;
export const jitterColor = B.jitterColor;
export const parseHex = B.parseHex;
export const rgbOfHex = B.rgbOfHex;
export const toHex = B.toHex;
export const hexString = B.hexString;
export const mixHex = B.mixHex;
