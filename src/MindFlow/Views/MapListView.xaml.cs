using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using MindFlow.Data;
using MindFlow.Localization;

namespace MindFlow.Views;

/// <summary>The start page: all maps, most recently changed first.</summary>
public partial class MapListView : UserControl
{
    public static readonly DependencyProperty ColumnsProperty =
        DependencyProperty.Register(nameof(Columns), typeof(int), typeof(MapListView), new PropertyMetadata(1));

    private const double MinCardWidth = 330;

    private readonly MainWindow _shell;
    private readonly MapRepository _maps;
    private List<MapCard> _cards = new List<MapCard>();

    public MapListView(MainWindow shell, MapRepository maps)
    {
        InitializeComponent();
        _shell = shell;
        _maps = maps;
    }

    /// <summary>How many cards fit side by side.</summary>
    public int Columns
    {
        get => (int)GetValue(ColumnsProperty);
        private set => SetValue(ColumnsProperty, value);
    }

    private MapCard? FocusedCard => (FocusManager.GetFocusedElement(_shell) as FrameworkElement)?.DataContext as MapCard;

    /// <param name="focusId">The map to put the keyboard focus on; by default the focus stays where it is.</param>
    public void Reload(string? focusId = null)
    {
        focusId ??= FocusedCard?.Id;
        bool isFocusElsewhere = focusId == null && FocusManager.GetFocusedElement(_shell) is Visual focused && IsAncestorOf(focused);
        DateTime now = DateTime.Now;
        List<MapCard> cards = _maps.List().Select(map => new MapCard(map, now)).ToList();
        if (!cards.SequenceEqual(_cards))
        {
            _cards = cards;
            Cards.ItemsSource = cards;
            EmptyHint.Visibility = cards.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        }

        if (isFocusElsewhere) return;
        MapCard? card = cards.Find(candidate => candidate.Id == focusId) ?? cards.FirstOrDefault();
        if (card != null) FocusCard(card);
        else Focus();
    }

    protected override void OnRenderSizeChanged(SizeChangedInfo info)
    {
        base.OnRenderSizeChanged(info);
        Columns = Math.Max(1, (int)(ActualWidth / MinCardWidth));
    }

    protected override void OnKeyDown(KeyEventArgs e)
    {
        base.OnKeyDown(e);
        if (e.Key == Key.N && Keyboard.Modifiers == ModifierKeys.Control) Create();
        else if (e.Key == Key.F2 && FocusedCard is { } renamed) Rename(renamed);
        else if (e.Key == Key.Delete && FocusedCard is { } deleted) Delete(deleted);
        else return;
        e.Handled = true;
    }

    private static MapCard CardOf(object element) => (MapCard)((FrameworkElement)element).DataContext;

    private static MapCard CardOfMenu(object menuItem) => CardOf(((ContextMenu)((MenuItem)menuItem).Parent).PlacementTarget);

    private void FocusCard(MapCard card)
    {
        UpdateLayout();
        DependencyObject? container = Cards.ItemContainerGenerator.ContainerFromItem(card);
        if (container != null) ((UIElement)VisualTreeHelper.GetChild(container, 0)).Focus();
    }

    private void Create()
    {
        string defaultTitle = Loc.T("default_map_title");
        string? title = DialogWindow.AskText(
            _shell, Loc.T("new_map"), Loc.T("map_name_hint"), defaultTitle, Loc.T("create"));
        if (title == null) return;
        TryChange(() => _shell.OpenMap(_maps.Create(title.Length == 0 ? defaultTitle : title, Loc.T("central_topic"))));
    }

    private void Rename(MapCard card)
    {
        string? title = DialogWindow.AskText(
            _shell, Loc.T("rename"), Loc.T("map_name_hint"), card.Title, Loc.T("ok"));
        if (string.IsNullOrEmpty(title) || title == card.Title) return;
        TryChange(() =>
        {
            if (!_maps.Rename(card.Id, title!)) _shell.ShowMessage(Loc.T("map_not_found"));
        });
        Reload(card.Id);
    }

    private void Delete(MapCard card)
    {
        if (!DialogWindow.ConfirmLoss(
            _shell, Loc.T("delete"), Loc.T("delete_map_confirm", card.Title), Loc.T("delete")))
        {
            return;
        }

        int index = _cards.IndexOf(card);
        TryChange(() => _maps.Delete(card.Id));
        Reload(_cards.ElementAtOrDefault(index + 1)?.Id ?? _cards.ElementAtOrDefault(index - 1)?.Id);
    }

    private void TryChange(Action change)
    {
        try
        {
            change();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _shell.ShowMessage(Loc.T("save_failed", e.Message));
        }
    }

    private void OnCreateClick(object sender, RoutedEventArgs e) => Create();

    private void OnLanguageClick(object sender, RoutedEventArgs e) => _shell.ToggleLanguage();

    private void OnCardClick(object sender, RoutedEventArgs e) => _shell.OpenMap(CardOf(sender).Id);

    private void OnMoreClick(object sender, RoutedEventArgs e)
    {
        // The button is inside the card, which would take the click as well.
        e.Handled = true;
        var menu = (ContextMenu)FindResource("CardMenu");
        menu.PlacementTarget = (UIElement)sender;
        menu.Placement = PlacementMode.Bottom;
        menu.IsOpen = true;
    }

    private void OnRenameClick(object sender, RoutedEventArgs e) => Rename(CardOfMenu(sender));

    private void OnDeleteClick(object sender, RoutedEventArgs e) => Delete(CardOfMenu(sender));
}
