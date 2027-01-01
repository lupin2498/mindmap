using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using MindFlow.Model;

namespace MindFlow.Editor;

/// <summary>
/// Shows a map and turns mouse, touch and wheel input into selection, panning, zooming and edit requests.
/// It never changes the map itself.
/// </summary>
public sealed class MindMapCanvas : FrameworkElement
{
    private const double MouseTolerance = 8;
    private const double TouchTolerance = 16;
    private const double TouchDragDistance = 10;
    private const double WheelStep = 60;
    private const double WheelZoomFactor = 1.15;
    private const double RevealMargin = 24;

    private readonly MapRenderer _renderer = new MapRenderer();
    private readonly MindMapLayout _layoutEngine;
    private readonly Viewport _viewport = new Viewport();
    private readonly MatrixTransform _transform = new MatrixTransform();
    private readonly DrawingVisual _content = new DrawingVisual();
    private readonly DrawingVisual _overlay = new DrawingVisual();
    private readonly Dictionary<int, PointD> _touches = new Dictionary<int, PointD>();

    private MindMapDoc? _doc;
    private LayoutResult? _layout;
    private bool _fitPending;

    private Gesture _gesture;
    private MouseButton _gestureButton;
    private PointD _pressedAt;
    private PointD _grabbedAt;
    private PointD _pointer;
    private bool _pressedOnce;
    private bool _swallowRightClick;
    private TopicBox? _pressedTopic;
    private TopicBox? _dropTarget;

    private string? _linkSourceId;
    private PointD? _linkPointer;
    private TopicBox? _linkTarget;

    public MindMapCanvas()
    {
        _layoutEngine = new MindMapLayout(_renderer);
        _content.Transform = _transform;
        _overlay.Transform = _transform;
        AddVisualChild(_content);
        AddVisualChild(_overlay);
        Focusable = true;
        FocusVisualStyle = null;
        ClipToBounds = true;

        // Nothing is typed here, so an input method such as Telex must not take keys meant as shortcuts.
        InputMethod.SetIsInputMethodEnabled(this, false);
    }

    private enum Gesture
    {
        None,
        Press,
        Pan,
        DragTopic,
        Pinch,
    }

    /// <summary>Another topic or link was selected, or nothing is any more.</summary>
    public event Action? SelectionChanged;

    public event Action? ZoomChanged;

    /// <summary>Raised when <see cref="IsLinking"/> goes back to false, before any <see cref="LinkRequested"/>.</summary>
    public event Action? LinkingEnded;

    public event Action<MindNode>? EditRequested;

    public event Action<MindNode>? EdgeLabelEditRequested;

    public event Action<CrossLink>? LinkEditRequested;

    public event Action<MindNode>? ToggleCollapsedRequested;

    /// <summary>A topic was dragged by the given distance.</summary>
    public event Action<MindNode, double, double>? MoveRequested;

    /// <summary>The first topic was dropped on the second.</summary>
    public event Action<MindNode, MindNode>? ReparentRequested;

    public event Action<MindNode, MindNode>? LinkRequested;

    public MindNode? SelectedTopic { get; private set; }

    public CrossLink? SelectedLink { get; private set; }

    /// <summary>Whether the user is picking the topic to connect to.</summary>
    public bool IsLinking => _linkSourceId != null;

    public double Zoom => _viewport.Scale;

    protected override int VisualChildrenCount => 2;

    private SizeD ScreenSize => new SizeD(ActualWidth, ActualHeight);

    private PointD ScreenCenter => new PointD(ActualWidth / 2, ActualHeight / 2);

    /// <summary>Shows <paramref name="doc"/>, or its new state after an edit. The selection stays if it still exists.</summary>
    public void Show(MindMapDoc doc)
    {
        bool isFirst = _doc == null;
        _doc = doc;
        Layout();
        EndLinking();
        CancelGesture();
        Select(_layout?.Find(SelectedTopic?.Id)?.Node, doc.Links.Find(link => link.Id == SelectedLink?.Id));
        if (isFirst) FitToScreen();
    }

    public void SelectTopic(string? topicId) => Select(_layout?.Find(topicId)?.Node, null);

    public void SelectLink(string? linkId) => Select(null, _doc?.Links.Find(link => link.Id == linkId));

    public void SelectNext(Direction direction)
    {
        if (_layout == null) return;
        TopicBox? current = _layout.Find(SelectedTopic?.Id);
        TopicBox? next = current == null ? _layout.Boxes[0] : TopicNavigator.Next(_layout, current, direction);
        if (next == null) return;
        SelectTopic(next.Node.Id);
        RevealSelection();
    }

    /// <summary>Scrolls just enough to have the selected topic on screen.</summary>
    public void RevealSelection()
    {
        if (_layout?.Find(SelectedTopic?.Id) is not { } box) return;
        _viewport.Reveal(box.Rect, ScreenSize, RevealMargin);
        ApplyViewport();
    }

    public void FitToScreen()
    {
        if (_layout == null) return;
        _fitPending = ActualWidth == 0 || ActualHeight == 0;
        if (_fitPending) return;
        _viewport.Fit(_layout.Bounds, ScreenSize);
        ApplyViewport();
    }

    public void ZoomBy(double factor)
    {
        _viewport.ZoomAt(ScreenCenter, factor);
        ApplyViewport();
    }

    /// <summary>Starts connecting the selected topic: the next click picks the other end.</summary>
    public void BeginLinking()
    {
        if (SelectedTopic == null) return;
        _linkSourceId = SelectedTopic.Id;
        Cursor = Cursors.Cross;
        TrackLink(IsMouseOver ? ToCanvas(Mouse.GetPosition(this)) : null);
    }

    public void EndLinking()
    {
        if (!IsLinking) return;
        _linkSourceId = null;
        _linkPointer = null;
        _linkTarget = null;
        Cursor = null;
        DrawOverlay();
        LinkingEnded?.Invoke();
    }

    /// <summary>Selects what is at the point and tells what it is, for a context menu.</summary>
    /// <returns>The topic at the lower end of the line at the point, if it is a parent-child line.</returns>
    public MindNode? SelectAt(Point screen)
    {
        if (_layout == null || _doc == null) return null;
        PointD p = ToCanvas(screen);
        TopicBox? topic = HitTest.Topic(_layout, p);
        CrossLink? link = topic == null ? HitLink(p, MouseTolerance) : null;
        Select(topic?.Node, link);
        return topic == null && link == null ? HitTest.Edge(_layout, _renderer, p, MouseTolerance / Zoom)?.Node : null;
    }

    /// <summary>The whole map as a picture, whatever part of it is on screen.</summary>
    public BitmapSource RenderBitmap() => _renderer.RenderBitmap(_layout!, _doc!.Links);

    protected override Visual GetVisualChild(int index) => index == 0 ? _content : _overlay;

    protected override AutomationPeer OnCreateAutomationPeer() => new FrameworkElementAutomationPeer(this);

    protected override void OnRender(DrawingContext dc)
    {
        // Also makes the empty parts of the canvas react to the mouse.
        dc.DrawRectangle(MapRenderer.CanvasBrush, null, new Rect(RenderSize));
    }

    protected override void OnRenderSizeChanged(SizeChangedInfo info)
    {
        base.OnRenderSizeChanged(info);
        if (_fitPending)
        {
            FitToScreen();
        }
        else
        {
            _viewport.PanBy(
                (info.NewSize.Width - info.PreviousSize.Width) / 2,
                (info.NewSize.Height - info.PreviousSize.Height) / 2);
            ApplyViewport();
        }
    }

    protected override void OnDpiChanged(DpiScale oldDpi, DpiScale newDpi)
    {
        base.OnDpiChanged(oldDpi, newDpi);
        Layout();
        DrawContent();
    }

    protected override void OnMouseDown(MouseButtonEventArgs e)
    {
        base.OnMouseDown(e);
        Focus();
        if (_layout == null || _gesture != Gesture.None) return;

        PointD screen = PointerPosition(e);
        if (e.ChangedButton == MouseButton.Middle)
        {
            StartGesture(Gesture.Pan, e.ChangedButton, screen);
        }
        else if (e.ChangedButton == MouseButton.Right)
        {
            // A right click that cancels linking should not open a menu as well.
            _swallowRightClick = IsLinking;
            EndLinking();
        }
        else if (e.ChangedButton == MouseButton.Left && !IsLinking)
        {
            // The first click of a double click may have landed elsewhere, such as on the card that opened this map.
            bool isDoubleClick = e.ClickCount == 2 && _pressedOnce;
            _pressedOnce = !isDoubleClick;
            if (isDoubleClick)
            {
                DoubleClick(screen, Tolerance(e));
                return;
            }

            _pressedTopic = HitTest.Topic(_layout, ToCanvas(screen));
            if (_pressedTopic != null) SelectTopic(_pressedTopic.Node.Id);
            StartGesture(Gesture.Press, e.ChangedButton, screen);
        }
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        PointD screen = PointerPosition(e);
        if (IsLinking)
        {
            TrackLink(ToCanvas(screen));
            return;
        }

        if (_gesture == Gesture.Press && IsDrag(e, screen))
        {
            _gesture = _pressedTopic?.Parent != null ? Gesture.DragTopic : Gesture.Pan;
            Cursor = Cursors.SizeAll;
        }

        if (_gesture == Gesture.Pan)
        {
            _viewport.PanBy(screen.X - _pointer.X, screen.Y - _pointer.Y);
            ApplyViewport();
        }

        _pointer = screen;
        if (_gesture == Gesture.DragTopic) TrackDrag();
    }

    protected override void OnMouseUp(MouseButtonEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.ChangedButton == MouseButton.Right && _swallowRightClick)
        {
            _swallowRightClick = false;
            e.Handled = true;
        }

        PointD p = ToCanvas(PointerPosition(e));
        if (IsLinking)
        {
            if (e.ChangedButton == MouseButton.Left) FinishLinking(p);
            return;
        }

        if (_gesture is Gesture.None or Gesture.Pinch || e.ChangedButton != _gestureButton) return;
        Gesture gesture = _gesture;
        TopicBox? topic = _pressedTopic, target = _dropTarget;
        CancelGesture();

        if (gesture == Gesture.Press)
        {
            Click(p, Tolerance(e));
        }
        else if (gesture == Gesture.DragTopic && topic != null)
        {
            if (target != null) ReparentRequested?.Invoke(topic.Node, target.Node);
            else MoveRequested?.Invoke(topic.Node, p.X - _grabbedAt.X, p.Y - _grabbedAt.Y);
        }
    }

    protected override void OnLostMouseCapture(MouseEventArgs e)
    {
        base.OnLostMouseCapture(e);
        if (_gesture != Gesture.Pinch) CancelGesture();
    }

    protected override void OnMouseLeave(MouseEventArgs e)
    {
        base.OnMouseLeave(e);
        if (IsLinking) TrackLink(null);
    }

    protected override void OnMouseWheel(MouseWheelEventArgs e)
    {
        base.OnMouseWheel(e);
        double notches = e.Delta / (double)Mouse.MouseWheelDeltaForOneLine;
        if (Keyboard.Modifiers.HasFlag(ModifierKeys.Control))
        {
            _viewport.ZoomAt(PointerPosition(e), Math.Pow(WheelZoomFactor, notches));
            ApplyViewport();
        }
        else if (Keyboard.Modifiers.HasFlag(ModifierKeys.Shift))
        {
            Scroll(notches, 0);
        }
        else
        {
            Scroll(0, notches);
        }

        e.Handled = true;
    }

    /// <summary>Scrolls by wheel notches; positive moves the map right and down.</summary>
    public void Scroll(double notchesX, double notchesY)
    {
        _viewport.PanBy(notchesX * WheelStep, notchesY * WheelStep);
        ApplyViewport();
    }

    // One finger acts as the mouse, which Windows takes care of. Only pinching needs its own handling.
    protected override void OnTouchDown(TouchEventArgs e)
    {
        base.OnTouchDown(e);
        CaptureTouch(e.TouchDevice);
        _touches[e.TouchDevice.Id] = TouchPosition(e);
        if (_touches.Count == 2)
        {
            CancelGesture();
            _gesture = Gesture.Pinch;
        }
    }

    protected override void OnTouchMove(TouchEventArgs e)
    {
        base.OnTouchMove(e);
        if (!_touches.ContainsKey(e.TouchDevice.Id)) return;
        (PointD oldCenter, double oldSpread) = Pinch();
        _touches[e.TouchDevice.Id] = TouchPosition(e);
        if (_gesture != Gesture.Pinch || _touches.Count != 2) return;

        (PointD center, double spread) = Pinch();
        _viewport.PanBy(center.X - oldCenter.X, center.Y - oldCenter.Y);
        if (oldSpread > 0 && spread > 0) _viewport.ZoomAt(center, spread / oldSpread);
        ApplyViewport();
    }

    protected override void OnTouchUp(TouchEventArgs e)
    {
        base.OnTouchUp(e);
        EndTouch(e.TouchDevice);
    }

    protected override void OnLostTouchCapture(TouchEventArgs e)
    {
        base.OnLostTouchCapture(e);
        EndTouch(e.TouchDevice);
    }

    private static PointD ToPointD(Point p) => new PointD(p.X, p.Y);

    private static double Tolerance(MouseEventArgs e) => e.StylusDevice == null ? MouseTolerance : TouchTolerance;

    /// <summary>Whether the pointer has moved far enough since the button went down.</summary>
    private bool IsDrag(MouseEventArgs e, PointD now)
    {
        double distanceX = Math.Abs(now.X - _pressedAt.X), distanceY = Math.Abs(now.Y - _pressedAt.Y);
        return e.StylusDevice == null
            ? distanceX >= SystemParameters.MinimumHorizontalDragDistance
                || distanceY >= SystemParameters.MinimumVerticalDragDistance
            : Math.Max(distanceX, distanceY) >= TouchDragDistance;
    }

    private PointD PointerPosition(MouseEventArgs e) => ToPointD(e.GetPosition(this));

    private PointD TouchPosition(TouchEventArgs e) => ToPointD(e.GetTouchPoint(this).Position);

    private PointD ToCanvas(PointD screen) => _viewport.ToCanvas(screen);

    private PointD ToCanvas(Point screen) => ToCanvas(ToPointD(screen));

    private CrossLink? HitLink(PointD p, double tolerance) =>
        HitTest.Link(_layout!, _doc!.Links, _renderer, p, tolerance / Zoom);

    private void Click(PointD p, double tolerance)
    {
        if (HitTest.Badge(_layout!, p) is { } collapsed)
        {
            // The branch opens under the pointer, so a second click must not act on what is there now.
            _pressedOnce = false;
            ToggleCollapsedRequested?.Invoke(collapsed.Node);
        }
        else if (HitTest.Topic(_layout!, p) == null)
        {
            CrossLink? link = HitLink(p, tolerance);
            MindNode? child = link == null ? HitTest.Edge(_layout!, _renderer, p, tolerance / Zoom)?.Node : null;
            Select(child, link);
        }
    }

    private void DoubleClick(PointD screen, double tolerance)
    {
        PointD p = ToCanvas(screen);
        if (HitTest.Topic(_layout!, p) is { } topic)
        {
            SelectTopic(topic.Node.Id);
            Later(() => EditRequested?.Invoke(topic.Node));
        }
        else if (HitLink(p, tolerance) is { } link)
        {
            SelectLink(link.Id);
            Later(() => LinkEditRequested?.Invoke(link));
        }
        else if (HitTest.Edge(_layout!, _renderer, p, tolerance / Zoom) is { } edge)
        {
            Later(() => EdgeLabelEditRequested?.Invoke(edge.Node));
        }
        else
        {
            _viewport.ZoomAt(screen, Zoom < 1.2 ? 1.5 : 0.6);
            ApplyViewport();
        }
    }

    /// <summary>Lets the mouse button come up before a dialog opens.</summary>
    private void Later(Action action) => Dispatcher.BeginInvoke(DispatcherPriority.Input, action);

    private void StartGesture(Gesture gesture, MouseButton button, PointD screen)
    {
        _gesture = gesture;
        _gestureButton = button;
        _pressedAt = screen;
        _grabbedAt = ToCanvas(screen);
        _pointer = screen;
        CaptureMouse();
    }

    private void CancelGesture()
    {
        if (_gesture == Gesture.None) return;
        _gesture = Gesture.None;
        _pressedTopic = null;
        _dropTarget = null;
        if (!IsLinking) Cursor = null;
        ReleaseMouseCapture();
        DrawOverlay();
    }

    private void TrackDrag()
    {
        _dropTarget = HitTest.DropTarget(_layout!, _pressedTopic!, ToCanvas(_pointer));
        DrawOverlay();
    }

    private void TrackLink(PointD? p)
    {
        _linkPointer = p;
        TopicBox? target = p == null ? null : HitTest.Topic(_layout!, p.Value);
        _linkTarget = target?.Node.Id == _linkSourceId ? null : target;
        DrawOverlay();
    }

    private void FinishLinking(PointD p)
    {
        TrackLink(p);
        MindNode? source = _layout!.Find(_linkSourceId)?.Node, target = _linkTarget?.Node;
        EndLinking();
        if (source != null && target != null) LinkRequested?.Invoke(source, target);
    }

    private (PointD Center, double Spread) Pinch()
    {
        PointD a = _touches.Values.First(), b = _touches.Values.Last();
        return (new PointD((a.X + b.X) / 2, (a.Y + b.Y) / 2), a.DistanceTo(b));
    }

    private void EndTouch(TouchDevice touch)
    {
        if (!_touches.Remove(touch.Id)) return;
        ReleaseTouchCapture(touch);
        if (_touches.Count < 2 && _gesture == Gesture.Pinch) _gesture = Gesture.None;
    }

    private void Select(MindNode? topic, CrossLink? link)
    {
        bool isSame = topic?.Id == SelectedTopic?.Id && link?.Id == SelectedLink?.Id;
        SelectedTopic = topic;
        SelectedLink = link;
        DrawContent();

        // To a screen reader, the canvas is whatever is selected on it.
        AutomationProperties.SetName(this, topic?.Text ?? link?.Label ?? "");
        if (isSame) return;
        UIElementAutomationPeer.FromElement(this)?.RaiseAutomationEvent(AutomationEvents.AutomationFocusChanged);
        SelectionChanged?.Invoke();
    }

    private void Layout()
    {
        if (_doc == null) return;
        _renderer.PixelsPerDip = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        _layout = _layoutEngine.Compute(_doc.Root);
    }

    private void DrawContent()
    {
        using DrawingContext dc = _content.RenderOpen();
        if (_layout != null) _renderer.Draw(dc, _layout, _doc!.Links, SelectedTopic?.Id, SelectedLink?.Id);
    }

    private void DrawOverlay()
    {
        using DrawingContext dc = _overlay.RenderOpen();
        if (_gesture == Gesture.DragTopic && _pressedTopic != null)
        {
            PointD p = ToCanvas(_pointer);
            _renderer.DrawDrag(dc, _pressedTopic, p.X - _grabbedAt.X, p.Y - _grabbedAt.Y, _dropTarget);
        }
        else if (_layout?.Find(_linkSourceId) is { } source)
        {
            _renderer.DrawNewLink(dc, source, _linkPointer, _linkTarget);
        }
    }

    private void ApplyViewport()
    {
        _transform.Matrix = new Matrix(Zoom, 0, 0, Zoom, _viewport.OffsetX, _viewport.OffsetY);
        if (_gesture == Gesture.DragTopic) TrackDrag();
        ZoomChanged?.Invoke();
    }
}
