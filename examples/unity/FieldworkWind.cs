// Fieldwork wind reference for Unity / C#. No packages required.
// Place next to your scripts and load scene.json with JsonUtility:
//   var scene = JsonUtility.FromJson<FieldworkScene>(File.ReadAllText(path));
using System;
using UnityEngine;

[Serializable]
public class FieldworkTerrain
{
    public float hills = 1f;
    public float roughness = 1f;
}

[Serializable]
public class FieldworkScene
{
    public int version = 2;
    public string name;
    public string flora = "grass";
    public int seed = 42;
    public float wind = 0.85f;
    public float density = 0.9f;
    public float height = 1f;
    public FieldworkTerrain terrain = new FieldworkTerrain();
    public string light = "morning";
    public float sun = 0.768f;
    public float time = 0f;
}

public struct FieldworkWindSample
{
    public float phase;
    public float gust;
}

public static class FieldworkWind
{
    public static float Fract(float x) => x - Mathf.Floor(x);

    public static float Hash2(float x, float y)
    {
        float ax = Fract(x * 0.1031f);
        float ay = Fract(y * 0.1030f);
        float az = Fract(x * 0.0973f);
        float dot = ax * (ay + 33.33f) + ay * (az + 33.33f) + az * (ax + 33.33f);
        ax += dot;
        ay += dot;
        az += dot;
        return Fract((ax + ay) * az);
    }

    public static float Noise2(float x, float y)
    {
        float ix = Mathf.Floor(x), iy = Mathf.Floor(y);
        float fx = Fract(x), fy = Fract(y);
        fx = fx * fx * (3f - 2f * fx);
        fy = fy * fy * (3f - 2f * fy);
        float a = Hash2(ix, iy), b = Hash2(ix + 1f, iy);
        float c = Hash2(ix, iy + 1f), d = Hash2(ix + 1f, iy + 1f);
        return Mathf.Lerp(Mathf.Lerp(a, b, fx), Mathf.Lerp(c, d, fx), fy);
    }

    public static float Smoothstep(float e0, float e1, float x)
    {
        float t = Mathf.Clamp01((x - e0) / (e1 - e0));
        return t * t * (3f - 2f * t);
    }

    public static float TerrainHeight(float x, float z, int seed, FieldworkTerrain terrain)
    {
        float hills = terrain != null ? terrain.hills : 1f;
        float rough = terrain != null ? terrain.roughness : 1f;
        float h = hills * (
            0.10f * Mathf.Sin(x * 1.15f + z * 0.5f + seed) +
            0.14f * Mathf.Sin(0.47f * x - 0.59f * z) +
            z * (
                0.049f * Mathf.Sin(0.28f * x + 0.106f * z + seed) +
                0.032f * Mathf.Cos(0.19f * x - 0.24f * z + seed)
            )
        );
        h += (rough - 1f) * 0.035f * Mathf.Sin(x * 2.7f + z * 3.1f + seed);
        return h;
    }

    public static FieldworkWindSample Sample(FieldworkScene scene, float t)
    {
        float phase = -t * (1.65f + 0.63f * scene.wind);
        return new FieldworkWindSample
        {
            phase = phase,
            gust = Mathf.Sin(phase) + 0.42f * Mathf.Sin(phase * 1.85f + t)
        };
    }

    public static float BladePhase(FieldworkScene scene, float t, float x, float z, float patchiness)
    {
        return x * 1.52f + z * 0.97f - t * (1.65f + 0.63f * scene.wind) + patchiness * 2.7f;
    }

    public static float BladeGust(FieldworkScene scene, float t, float x, float z, float patchiness)
    {
        float phase = BladePhase(scene, t, x, z, patchiness);
        return Mathf.Sin(phase) + 0.42f * Mathf.Sin(phase * 1.85f + z * 0.5f + t);
    }

    public static float BladeBend(FieldworkScene scene, float t, float x, float z, float a, float b, float gust)
    {
        return (b - 0.48f) * 0.95f + scene.wind * (
            0.34f + 0.24f * gust + 0.09f * Mathf.Sin(t * 5f + a * 15f + x * 4f)
        );
    }
}

// Drop on any object to publish the shared gust to shaders as _FieldworkGust.
public class FieldworkWindDriver : MonoBehaviour
{
    public FieldworkScene scene = new FieldworkScene();
    public float timeScale = 1f;
    private float time;

    private void Update()
    {
        time += Time.deltaTime * timeScale;
        FieldworkWindSample sample = FieldworkWind.Sample(scene, time);
        Shader.SetGlobalFloat("_FieldworkGust", sample.gust);
    }
}
