using System.Collections.ObjectModel;
using System.Windows.Input;
using RovOverlay.Desktop.Core;
using RovOverlay.Desktop.Models;
using RovOverlay.Desktop.Services;

namespace RovOverlay.Desktop.ViewModels;

// Ctrl+K in Pro (P6): one box that jumps to any screen, team or tournament by name. Teams and tournaments are read
// from the backend each time it opens, so the list is never stale; screens and actions are fixed.
public sealed class SearchViewModel : ObservableObject
{
    private readonly AppServices _s;
    private readonly ShellViewModel _shell;
    private List<SearchHit> _all = [];
    private bool _isOpen;
    private string _query = "";
    private SearchHit? _selected;

    public SearchViewModel(AppServices services, ShellViewModel shell)
    {
        _s = services;
        _shell = shell;
        OpenCommand = new RelayCommand(() => _ = OpenAsync());
        CloseCommand = new RelayCommand(() => IsOpen = false);
        GoCommand = new RelayCommand(p => Go(p as SearchHit ?? Selected));
        MoveCommand = new RelayCommand(p => Move(p is string s && int.TryParse(s, out var step) ? step : 1));
    }

    public ICommand OpenCommand { get; }
    public ICommand CloseCommand { get; }
    public ICommand GoCommand { get; }
    public ICommand MoveCommand { get; }
    public ObservableCollection<SearchHit> Hits { get; } = new();

    public bool IsOpen { get => _isOpen; set => Set(ref _isOpen, value); }
    public SearchHit? Selected { get => _selected; set => Set(ref _selected, value); }

    public string Query
    {
        get => _query;
        set
        {
            if (Set(ref _query, value ?? "")) Filter();
        }
    }

    public bool NoHits => Hits.Count == 0;

    private async Task OpenAsync()
    {
        if (!UiMode.IsPro) return; // Pro only (design system 3.7); Easy keeps the rail as the one way around
        Query = "";
        _all = Fixed();
        Filter();
        IsOpen = true;
        try
        {
            var teams = (await _s.Api.GetAsync<TeamList>("/api/teams")).Teams ?? [];
            var tournaments = (await _s.Api.GetAsync<TournamentList>("/api/tournaments")).Tournaments ?? [];
            _all = Fixed()
                .Concat(tournaments.Select(t => new SearchHit(t.Name, Loc.T("Search.Tournament"),
                    () => _shell.Open(new TournamentViewModel(_s, _shell, t.Id)))))
                .Concat(teams.Select(t => new SearchHit(t.Name, Loc.T("Search.Team"),
                    () => _shell.Open(new TeamProfileViewModel(_s, _shell, t.Id)))))
                .ToList();
            Filter();
        }
        catch
        {
            // Screens still work without the backend; teams and tournaments come back on the next open.
        }
    }

    private List<SearchHit> Fixed()
    {
        var screen = Loc.T("Search.Screen");
        var hits = _shell.NavItems.Concat(_shell.BottomItems)
            .Select(item => new SearchHit(item.Title, screen, () => _shell.NavigateTo(item.Key)))
            .ToList();
        hits.Add(new SearchHit(Loc.T("Nav.Hotkeys"), screen, () => _shell.NavigateTo("hotkeys")));
        hits.Add(new SearchHit(Loc.T("Search.Sound"), screen, () => _shell.Open(new SoundViewModel(_s, _shell))));
        return hits;
    }

    private void Filter()
    {
        Hits.Clear();
        foreach (var hit in SearchMatch.Rank(_all, Query).Take(12)) Hits.Add(hit);
        Selected = Hits.FirstOrDefault();
        OnPropertyChanged(nameof(NoHits));
    }

    private void Move(int step)
    {
        if (Hits.Count == 0) return;
        var i = Selected is null ? -1 : Hits.IndexOf(Selected);
        Selected = Hits[Math.Clamp(i + step, 0, Hits.Count - 1)];
    }

    private void Go(SearchHit? hit)
    {
        if (hit is null) return;
        IsOpen = false;
        hit.Go();
    }
}
