// Fieldwork/Grass - unlit vertex-colour grass with runtime wind.
// Works with FieldworkWind.cs, which sets the _Fieldwork* globals.
Shader "Fieldwork/Grass"
{
    Properties
    {
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Cull", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "Queue" = "Geometry" }
        Cull [_Cull]

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float4 color : COLOR;
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float4 color : COLOR;
            };

            float _FieldworkTime;
            float _FieldworkWind;
            float _FieldworkSeed;
            float _FieldworkHeight;

            v2f vert (appdata v)
            {
                v2f o;
                float3 world = mul(unity_ObjectToWorld, v.vertex).xyz;
                float weight = saturate(v.vertex.y / max(_FieldworkHeight, 0.001));
                weight *= weight;
                float patch = sin(world.x * 0.51 + _FieldworkSeed) * 0.5 + 0.5;
                float phase = world.x * 1.52 + world.z * 0.97
                    - _FieldworkTime * (1.65 + 0.63 * _FieldworkWind) + patch * 2.7;
                float gust = sin(phase) + 0.42 * sin(phase * 1.85 + world.z * 0.5 + _FieldworkTime);
                v.vertex.xz += float2(
                    0.24 * sin(phase) + 0.10 * gust,
                    0.10 * cos(phase * 0.8)
                ) * weight * _FieldworkWind;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.color = v.color;
                return o;
            }

            fixed4 frag (v2f i) : SV_Target
            {
                return fixed4(i.color.rgb, 1);
            }
            ENDCG
        }
    }
    Fallback Off
}
