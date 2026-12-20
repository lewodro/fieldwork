// FieldworkWind.cs
// Runtime wind for a Fieldwork glTF/GLB imported into Unity.
//
// 1. Drop this file anywhere in Assets and add the component to a GameObject.
// 2. Assign the scene.json exported by `fieldwork build ... --format all`.
// 3. Use Fieldwork/Grass (FieldworkGrass.shader) or read the globals in your
//    own shader: _FieldworkTime, _FieldworkWind, _FieldworkSeed, _FieldworkHeight.
//
// The model matches docs/SPEC.md and fieldwork-core.js. No packages needed.

using System;
using UnityEngine;

[Serializable]
public class FieldworkTerrain
{
    public float hills = 1f;
    public float roughness = 1f;
}

[Serializable]
public class FieldworkSceneData
{
    public int version = 2;
    public string name = "Fieldwork";
    public string flora = "grass";
    public int seed = 42;
    public float wind = 0.85f;
    public float density = 0.9f;
    public float height = 1f;
    public FieldworkTerrain terrain = new FieldworkTerrain();
    public string light = "morning";
    public float sun = 0.768f;
    public float water = 0f;
    public float fall = 0f;
    public float time = 0f;
}

[ExecuteAlways]
[AddComponentMenu("Fieldwork/Wind")]
public class FieldworkWind : MonoBehaviour
{
    static readonly int TimeId = Shader.PropertyToID("_FieldworkTime");
    static readonly int WindId = Shader.PropertyToID("_FieldworkWind");
    static readonly int SeedId = Shader.PropertyToID("_FieldworkSeed");
    static readonly int HeightId = Shader.PropertyToID("_FieldworkHeight");

    [Tooltip("scene.json from a Fieldwork build or the studio export.")]
    public TextAsset sceneJson;

    [Tooltip("Multiplies Unity time. 0 freezes the field.")]
    public float timeScale = 1f;

    [Tooltip("Approximate mesh height in metres, used to fade sway from root to tip.")]
    public float fieldHeight = 1.5f;

    public FieldworkSceneData scene = new FieldworkSceneData();

    void OnEnable()
    {
        Load();
        Apply();
    }

    void Update()
    {
        Shader.SetGlobalFloat(TimeId, Time.time * timeScale);
    }

    public void Load()
    {
        if (!sceneJson) return;
        try
        {
            scene = JsonUtility.FromJson<FieldworkSceneData>(sceneJson.text) ?? new FieldworkSceneData();
        }
        catch (Exception error)
        {
            Debug.LogWarning("Fieldwork: could not read scene JSON. " + error.Message);
        }
    }

    public void Apply()
    {
        Shader.SetGlobalFloat(WindId, scene.wind);
        Shader.SetGlobalFloat(SeedId, scene.seed);
        Shader.SetGlobalFloat(HeightId, Mathf.Max(0.001f, fieldHeight));
        Shader.SetGlobalFloat(TimeId, Time.time * timeScale);
    }
}
