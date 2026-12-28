[out:json][timeout:25];
(
way["highway"~"^(primary|secondary|tertiary)$"](27.669,85.269,27.742,85.371);
way["waterway"="river"](27.669,85.269,27.742,85.371);
way["highway"~"^(residential|living_street|pedestrian|footway|path|steps|unclassified|service)$"](27.699,85.303,27.712,85.320);
); out geom;
(
nwr["tourism"~"^(museum|viewpoint|attraction)$"]["name"](27.669,85.269,27.742,85.371);
nwr["historic"~"^(monument|castle|archaeological_site)$"]["name"](27.669,85.269,27.742,85.371);
); out center;
