# Meshy environment sources

The original Meshy exports are intentionally not committed because they total about
228 MB and 4.5 million triangles. The Quest-ready results live in `public/models`.

Rebuild them with Blender:

```powershell
blender --background --python tools/optimize_meshy_environments.py -- `
  public/models FOREST.glb VILLAGE.glb FARM.glb
```

The script grounds and centers each scene, applies a real-world scale, reduces the
combined triangle count to 190,000 and resizes embedded PBR textures to 1024 px.
