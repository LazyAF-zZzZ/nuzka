using System.Windows;
using System.Windows.Media;

namespace RovOverlay.Desktop.Core;

// The round charts of Home: a donut (Value of the ring in Brush over the track), the setup ring (Segments with gaps:
// the first Done in Brush, the next one in NextBrush, the rest track) and the half-circle gauge (Half: Value in Brush,
// the rest in TrackBrush, left to right). Drawn, not templated, so it costs one element however many segments.
public sealed class RingChart : FrameworkElement
{
    public static readonly DependencyProperty ValueProperty = Register(nameof(Value), 0.0);
    public static readonly DependencyProperty SegmentsProperty = Register(nameof(Segments), 1);
    public static readonly DependencyProperty DoneProperty = Register(nameof(Done), 0);
    public static readonly DependencyProperty HalfProperty = Register(nameof(Half), false);
    public static readonly DependencyProperty ThicknessProperty = Register(nameof(Thickness), 10.0);
    public static readonly DependencyProperty BrushProperty = Register<Brush?>(nameof(Brush), null);
    public static readonly DependencyProperty NextBrushProperty = Register<Brush?>(nameof(NextBrush), null);
    public static readonly DependencyProperty TrackBrushProperty = Register<Brush?>(nameof(TrackBrush), null);

    public double Value { get => (double)GetValue(ValueProperty); set => SetValue(ValueProperty, value); }
    public int Segments { get => (int)GetValue(SegmentsProperty); set => SetValue(SegmentsProperty, value); }
    public int Done { get => (int)GetValue(DoneProperty); set => SetValue(DoneProperty, value); }
    public bool Half { get => (bool)GetValue(HalfProperty); set => SetValue(HalfProperty, value); }
    public double Thickness { get => (double)GetValue(ThicknessProperty); set => SetValue(ThicknessProperty, value); }
    public Brush? Brush { get => (Brush?)GetValue(BrushProperty); set => SetValue(BrushProperty, value); }
    public Brush? NextBrush { get => (Brush?)GetValue(NextBrushProperty); set => SetValue(NextBrushProperty, value); }
    public Brush? TrackBrush { get => (Brush?)GetValue(TrackBrushProperty); set => SetValue(TrackBrushProperty, value); }

    private static DependencyProperty Register<T>(string name, T fallback) =>
        DependencyProperty.Register(name, typeof(T), typeof(RingChart),
            new FrameworkPropertyMetadata(fallback, FrameworkPropertyMetadataOptions.AffectsRender));

    protected override void OnRender(DrawingContext dc)
    {
        var size = Math.Min(ActualWidth, Half ? ActualHeight * 2 : ActualHeight);
        if (size <= Thickness * 2) return;
        var radius = (size - Thickness) / 2;
        var centre = new Point(ActualWidth / 2, Half ? ActualHeight : ActualHeight / 2);
        var value = Math.Clamp(double.IsNaN(Value) ? 0 : Value, 0, 1);

        if (Half)
        {
            // From the left end (180°) clockwise over the top to the right end (360°).
            Arc(dc, centre, radius, 180, 180 + 180 * value, Brush, PenLineCap.Flat);
            Arc(dc, centre, radius, 180 + 180 * value, 360, TrackBrush, PenLineCap.Flat);
            return;
        }

        if (Segments <= 1)
        {
            Arc(dc, centre, radius, 0, 360, TrackBrush, PenLineCap.Flat);
            if (value > 0) Arc(dc, centre, radius, -90, -90 + 360 * value, Brush, PenLineCap.Flat);
            return;
        }

        // Segments with a gap of about one ring thickness between them, starting at the top.
        var gap = Thickness / radius * 180 / Math.PI;
        var span = 360.0 / Segments;
        for (var i = 0; i < Segments; i++)
        {
            var brush = i < Done ? Brush : i == Done ? NextBrush ?? TrackBrush : TrackBrush;
            var start = -90 + i * span + gap / 2;
            Arc(dc, centre, radius, start, start + span - gap, brush, PenLineCap.Flat);
        }
    }

    // Angles in degrees, 0 = three o'clock, growing clockwise (screen y points down).
    private void Arc(DrawingContext dc, Point centre, double radius, double from, double to, Brush? brush, PenLineCap cap)
    {
        if (brush is null || to - from <= 0.01) return;
        var pen = new Pen(brush, Thickness) { StartLineCap = cap, EndLineCap = cap };
        if (to - from >= 359.99)
        {
            dc.DrawEllipse(null, pen, centre, radius, radius);
            return;
        }
        Point At(double degrees) => new(centre.X + radius * Math.Cos(degrees * Math.PI / 180),
                                        centre.Y + radius * Math.Sin(degrees * Math.PI / 180));
        var figure = new PathFigure { StartPoint = At(from), IsClosed = false };
        figure.Segments.Add(new ArcSegment(At(to), new Size(radius, radius), 0, to - from > 180, SweepDirection.Clockwise, true));
        dc.DrawGeometry(null, pen, new PathGeometry([figure]));
    }
}
