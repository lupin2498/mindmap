using System;
using System.Diagnostics;
using System.Linq;
using Xunit;
using static MindFlow.UiTests.RunningApp;

namespace MindFlow.UiTests;

/// <summary>
/// Installs MindFlow the way people do. For a Windows that is set up for Vietnam; MINDFLOW_SETUP names the setup.
/// </summary>
[Trait("Stage", "Setup")]
public sealed class SetupTests : IClassFixture<CleanProfile>
{
    [Fact]
    public void Installs_with_the_mouse_and_starts_the_app()
    {
        using Process setup = Process.Start(Environment.GetEnvironmentVariable("MINDFLOW_SETUP")!);
        IntPtr window = WindowOf(setup);
        Screenshot("setup-folder");
        Input.Click(ButtonAt(window, "Cài đặt"));
        Input.Click(ButtonAt(window, "Hoàn thành"));
        Assert.True(setup.WaitForExit((int)Patience.TotalMilliseconds));
        Assert.Equal(0, setup.ExitCode);

        Becomes(1, () => Process.GetProcessesByName("MindFlow").Length);
        using var app = new RunningApp(Process.GetProcessesByName("MindFlow").Single());
        Becomes(true, () => app.HasButton("Sơ đồ tư duy mới"));
        app.CreateMap("Bản đồ đầu tiên");
        Screenshot("setup-done");
        app.Close();
    }
}
