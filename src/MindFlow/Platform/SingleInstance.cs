using System;
using System.Threading;

namespace MindFlow.Platform;

/// <summary>
/// Makes sure only one MindFlow runs per user, because two would overwrite each other's changes to the same map.
/// Starting it again brings the running one to the front.
/// </summary>
public sealed class SingleInstance : IDisposable
{
    private const string SignalName = @"Local\MindFlow.Activate";

    private readonly EventWaitHandle _signal;

    private SingleInstance(EventWaitHandle signal) => _signal = signal;

    /// <summary>Raised on a background thread when the app is started again.</summary>
    public event Action? ActivationRequested;

    /// <returns>Null if the app is already running; that one has then been told to come to the front.</returns>
    public static SingleInstance? Acquire()
    {
        var signal = new EventWaitHandle(false, EventResetMode.AutoReset, SignalName, out bool isFirst);
        if (!isFirst)
        {
            // Windows only lets a window come to the front if the program the user just started allows it.
            NativeMethods.AllowSetForegroundWindow(NativeMethods.AnyProcess);
            signal.Set();
            signal.Dispose();
            return null;
        }

        var instance = new SingleInstance(signal);
        ThreadPool.RegisterWaitForSingleObject(
            signal, (_, _) => instance.ActivationRequested?.Invoke(), null, Timeout.Infinite, executeOnlyOnce: false);
        return instance;
    }

    public void Dispose() => _signal.Dispose();
}
