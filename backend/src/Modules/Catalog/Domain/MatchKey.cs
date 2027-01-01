using System.Text;

namespace Platform.Modules.Catalog.Domain;

/// <summary>
/// One spelling for a code, so "A 1", "a-1" and "A_1" are the same model or building.
/// The apps use the same rule: clients/packages/core/src/unitMedia.ts.
/// </summary>
public static class MatchKey
{
    public static string Of(string? text)
    {
        var key = new StringBuilder();
        foreach (var letter in (text ?? string.Empty).Normalize(NormalizationForm.FormKC).ToLowerInvariant())
        {
            if (char.IsWhiteSpace(letter) || letter is '-' or '_' or '.' or '/' or '\\' or '–' or '—')
            {
                if (key.Length > 0 && key[^1] != '-')
                {
                    key.Append('-');
                }
            }
            else if (letter != 'ـ')
            {
                key.Append(letter switch
                {
                    >= '٠' and <= '٩' => (char)('0' + (letter - '٠')),
                    >= '۰' and <= '۹' => (char)('0' + (letter - '۰')),
                    'أ' or 'إ' or 'آ' => 'ا',
                    'ة' => 'ه',
                    'ى' => 'ي',
                    _ => letter
                });
            }
        }

        return key.ToString().TrimEnd('-');
    }
}
