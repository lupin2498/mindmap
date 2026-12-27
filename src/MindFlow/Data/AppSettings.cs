using System;
using System.IO;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using MindFlow.Localization;

namespace MindFlow.Data;

/// <summary>What the app remembers between runs. Losing it is harmless, so it never stops the app from working.</summary>
[DataContract]
public sealed class AppSettings
{
    private static readonly DataContractJsonSerializer Serializer = new DataContractJsonSerializer(typeof(AppSettings));

    /// <summary>Null until the user picks one; the app then follows Windows.</summary>
    public Language? Language
    {
        get => LanguageCode switch
        {
            "vi" => Localization.Language.Vietnamese,
            "en" => Localization.Language.English,
            _ => null,
        };
        set => LanguageCode = value == Localization.Language.Vietnamese ? "vi" : "en";
    }

    /// <summary>Size of the window when it is not maximized, or 0 if not known yet.</summary>
    [DataMember(Name = "windowWidth")]
    public double WindowWidth { get; set; }

    [DataMember(Name = "windowHeight")]
    public double WindowHeight { get; set; }

    [DataMember(Name = "maximized")]
    public bool IsMaximized { get; set; }

    [DataMember(Name = "language", EmitDefaultValue = false)]
    private string? LanguageCode { get; set; }

    public static AppSettings Load(string file)
    {
        try
        {
            using FileStream stream = File.OpenRead(file);
            return (AppSettings?)Serializer.ReadObject(stream) ?? new AppSettings();
        }
        catch (Exception)
        {
            // Missing on the first run, or damaged.
            return new AppSettings();
        }
    }

    public void Save(string file)
    {
        try
        {
            using FileStream stream = File.Create(file);
            Serializer.WriteObject(stream, this);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
        }
    }
}
