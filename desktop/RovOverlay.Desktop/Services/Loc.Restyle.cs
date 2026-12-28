namespace RovOverlay.Desktop.Services;

// P6: the remaining screens in the Nuzka 4 look, text size, and Ctrl+K search (Pro). Merged last, so a key here
// replaces an older wording of the same key.
public sealed partial class Loc
{
    private static readonly Dictionary<string, string> RestyleEn = new()
    {
        ["Settings.TextSize"] = "TEXT SIZE",
        ["Teams.Title"] = "Teams",
        ["Teams.EasyHint"] = "Click a team to change its name, logo or players.",
        ["Analytics.Title"] = "Stats",
        ["Stats.WithWinner"] = "Games with a winner",
        ["Stats.HeroesUsed"] = "Heroes used",
        ["Stats.OfGames"] = "{0} of {1} games",
        ["Stats.OfHeroes"] = "{0} of {1} heroes",
        ["Stats.MostPicked"] = "Most picked heroes",
        ["Stats.MostBanned"] = "Most banned heroes",
        ["Stats.OneGame"] = "1 game",
        ["Stats.Games"] = "{0} games",
        ["Search.Placeholder"] = "Go to a screen, team or tournament",
        ["Search.Screen"] = "Screen",
        ["Search.Team"] = "Team",
        ["Search.Tournament"] = "Tournament",
        ["Search.Sound"] = "Sound",
        ["Search.None"] = "Nothing by that name.",
        ["Search.Keys"] = "↑ ↓ to choose · Enter to open · Esc to close",
        // Hints that named the old navigation (title bar > OBS sources, the Control Panel page)
        ["Scenes.Note"] = "Starting soon, Be right back, Ending, VS and the lower third are separate graphics in OBS (see the Overlay screen). Changes reach them at once.",
        ["Control.ShowTagsTip"] = "Show each team's tag as a badge on its logo on the draft graphic, separate from the name. A team without a tag shows none. Move the badge in the editor: Overlay, then Draft 1080p.",
        ["Hotkeys.RoundNote"] = "The same as the round arrows on Live's Control panel.",
        ["Home.ReadyTip"] = "Put on air and go to Live",
        ["Bracket.Hint"] = "Double-click a match, or press its play button, to put it on air and go straight to Live. Type in the score boxes to record a result.",
        ["Bracket.OnAirTip"] = "Put this match on air and open Live for it",
        ["Hotkeys.AllReset"] = "Control panel keys reset",
        ["Tour.ObsHint"] = "These show this tournament even when another one is on air. The rest are on the Overlay screen.",
        ["TStats.NoPlayers"] = "No player data yet. It counts drafts from version 3.0.13 on, using the player names on Live's Control panel.",
        ["Settings.UiModeHint"] = "Easy is bigger and simpler. Pro fits more on screen and adds the expert tools: update channel, server details and the log.",
    };

    private static readonly Dictionary<string, string> RestyleTh = new()
    {
        ["Settings.TextSize"] = "ขนาดตัวอักษร",
        ["Teams.Title"] = "ทีม",
        ["Teams.EasyHint"] = "กดที่ทีมเพื่อแก้ชื่อ โลโก้ หรือผู้เล่น",
        ["Analytics.Title"] = "สถิติ",
        ["Stats.WithWinner"] = "เกมที่มีผลแพ้ชนะ",
        ["Stats.HeroesUsed"] = "ฮีโร่ที่ถูกใช้",
        ["Stats.OfGames"] = "{0} จาก {1} เกม",
        ["Stats.OfHeroes"] = "{0} จาก {1} ตัว",
        ["Stats.MostPicked"] = "ฮีโร่ที่ถูกเลือกมากที่สุด",
        ["Stats.MostBanned"] = "ฮีโร่ที่ถูกแบนมากที่สุด",
        ["Stats.OneGame"] = "1 เกม",
        ["Stats.Games"] = "{0} เกม",
        ["Search.Placeholder"] = "ไปที่หน้าจอ ทีม หรือทัวร์นาเมนต์",
        ["Search.Screen"] = "หน้าจอ",
        ["Search.Team"] = "ทีม",
        ["Search.Tournament"] = "ทัวร์นาเมนต์",
        ["Search.Sound"] = "เสียง",
        ["Search.None"] = "ไม่พบชื่อนี้",
        ["Search.Keys"] = "↑ ↓ เลือก · Enter เปิด · Esc ปิด",
        ["Scenes.Note"] = "ฉาก Starting soon, Be right back, Ending, VS และแถบชื่อเป็นกราฟิกแยกกันใน OBS (ดูที่หน้า Overlay) ค่าที่แก้ถึงกราฟิกทันที",
        ["Control.ShowTagsTip"] = "แสดงแท็กของแต่ละทีมเป็นป้ายที่โลโก้บนกราฟิกดราฟต์ แยกจากชื่อ ทีมที่ไม่มีแท็กจะไม่ขึ้น ย้ายป้ายได้ในตัวแก้ไข: Overlay แล้ว Draft 1080p",
        ["Hotkeys.RoundNote"] = "เหมือนกดลูกศรรอบบนแผงควบคุมในหน้าไลฟ์",
        ["Home.ReadyTip"] = "ขึ้นจอแล้วไปหน้าไลฟ์",
        ["Bracket.Hint"] = "ดับเบิลคลิกที่คู่ที่ต้องการ หรือกดปุ่มเล่นบนคู่นั้น เพื่อเอาขึ้นจอแล้วเข้าหน้าไลฟ์ให้เลย กรอกคะแนนในช่องเพื่อบันทึกผล",
        ["Bracket.OnAirTip"] = "เอาคู่นี้ขึ้นจอ แล้วเปิดหน้าไลฟ์ของคู่นี้ให้เลย",
        ["Hotkeys.AllReset"] = "คืนค่าคีย์ลัดแผงควบคุมแล้ว",
        ["Tour.ObsHint"] = "ลิงก์ชุดนี้แสดงทัวร์นาเมนต์นี้เสมอ แม้อีกรายการจะออกอากาศอยู่ ลิงก์ที่เหลืออยู่ที่หน้า Overlay",
        ["TStats.NoPlayers"] = "ยังไม่มีข้อมูลผู้เล่น นับจากดราฟต์ตั้งแต่เวอร์ชัน 3.0.13 โดยใช้ชื่อผู้เล่นในแผงควบคุมหน้าไลฟ์",
        ["Settings.UiModeHint"] = "ง่าย: ตัวใหญ่ ใช้ง่าย  โปร: เห็นได้มากกว่าในจอเดียว และมีเครื่องมือสำหรับคนคล่องแล้ว: ช่องทางอัปเดต รายละเอียดเซิร์ฟเวอร์ และบันทึกการทำงาน",
    };
}
