import { entryColors } from '../config/entryTheme';

export const mapMarkerColors = { reporter: '#2D6CFF', responder: entryColors.red } as const;

// Paint overrides for the OpenFreeMap Liberty layers. Geometry, labels, and attribution stay with the base style.
export const mapTheme: Record<string, [property: string, color: string]> = {
  background: ['background-color', '#F6F2EB'],
  landuse_residential: ['fill-color', '#EDE7DD'],
  building: ['fill-color', '#DDD5C9'],
  'building-3d': ['fill-extrusion-color', '#DDD5C9'],
  park: ['fill-color', '#D8E5D7'],
  park_outline: ['line-color', '#C4D6C4'],
  landcover_grass: ['fill-color', '#DFE8D7'],
  landcover_wood: ['fill-color', '#CBDDCB'],
  landcover_wetland: ['fill-color', '#D5E6DC'],
  water: ['fill-color', '#A7CFD2'],
  waterway_river: ['line-color', '#8EBFC4'],
  waterway_other: ['line-color', '#9AC6CA'],
  road_minor: ['line-color', '#FFFCF6'],
  road_minor_casing: ['line-color', '#D4CCBF'],
  road_secondary_tertiary: ['line-color', '#F9EAD0'],
  road_secondary_tertiary_casing: ['line-color', '#DDC59C'],
  road_trunk_primary: ['line-color', '#F5DDB6'],
  road_trunk_primary_casing: ['line-color', '#D4B17E'],
  road_motorway: ['line-color', '#F1D1A6'],
  road_motorway_casing: ['line-color', '#CBA273'],
  bridge_street: ['line-color', '#FFFCF6'],
  bridge_secondary_tertiary: ['line-color', '#F9EAD0'],
  bridge_trunk_primary: ['line-color', '#F5DDB6'],
  bridge_motorway: ['line-color', '#F1D1A6'],
  'highway-name-minor': ['text-color', '#504941'],
  'highway-name-major': ['text-color', '#40372E'],
  water_name_point_label: ['text-color', '#335F67'],
  water_name_line_label: ['text-color', '#335F67'],
};
