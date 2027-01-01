using System;
using System.Text;
using MindFlow.Data;
using Xunit;

namespace MindFlow.Tests;

public class ExportFileNameTests
{
    [Theory]
    [InlineData("Kế hoạch 2026", "Kế hoạch 2026")]
    [InlineData("  A/B: \"c\"? <d>|*\\ ", "AB c d")]
    [InlineData("a_b-c", "a_b-c")]
    [InlineData("🚀?!", "map")]
    [InlineData("", "map")]
    [InlineData("1234567890123456789012345678901234567890+more", "1234567890123456789012345678901234567890")]
    [InlineData("123456789012345678901234567890123456789 cut at the space", "123456789012345678901234567890123456789")]
    public void Keeps_only_what_a_file_name_can_hold(string title, string expected) =>
        Assert.Equal(
            $"MindFlow_{expected}_20260307_040506.png",
            ExportFileName.For(title, new DateTime(2026, 3, 7, 4, 5, 6)));

    [Fact]
    public void Keeps_accents_typed_in_decomposed_form() =>
        Assert.StartsWith("MindFlow_Kế hoạch_", ExportFileName.For("Kế hoạch".Normalize(NormalizationForm.FormD), DateTime.Now));
}
