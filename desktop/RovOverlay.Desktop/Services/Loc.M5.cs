namespace RovOverlay.Desktop.Services;

// Hotkeys and Guide strings.
public sealed partial class Loc
{
    private static readonly Dictionary<string, string> M5En = new()
    {
        ["Hotkeys.Local"] = "CONTROL PANEL KEYS",
        ["Hotkeys.LocalNote"] = "Work while this app has focus",
        ["Hotkeys.LocalHint"] = "Tapping a modifier on its own (Alt, Ctrl, Shift) is allowed and is the default for the banner toggle. It fires on release, and only when tapped alone, so Alt+Tab still switches windows without cutting your banner off air.",
        ["Hotkeys.Global"] = "HOTKEYS",
        ["Hotkeys.GlobalNote"] = "Work everywhere, even while OBS or the game has focus",
        ["Hotkeys.GlobalEnabled"] = "Switched on",
        ["Hotkeys.GlobalHint"] = "These keep working while OBS or the game has focus. They need Ctrl, Alt, Shift or Win, and Windows gives each one to whichever program asks first, so a key another program already holds is shown in red.",
        ["Hotkeys.ToggleBanner"] = "Show / hide overlay banner",
        ["Hotkeys.ToggleBannerNote"] = "Fades the banner off air and back",
        ["Hotkeys.PauseResume"] = "Pause / resume draft timer",
        ["Hotkeys.PrevPhase"] = "Previous draft phase",
        ["Hotkeys.NextPhase"] = "Next draft phase",
        ["Hotkeys.Undo"] = "Undo last pick or ban",
        ["Hotkeys.Change"] = "Change",
        ["Hotkeys.Default"] = "Default",
        ["Hotkeys.PressAKey"] = "Press a key…",
        ["Hotkeys.NotSet"] = "Not set",
        ["Hotkeys.Cancelled"] = "Cancelled",
        ["Hotkeys.NeedsModifier"] = "A hotkey needs Ctrl, Alt, Shift or Win",
        ["Hotkeys.RegisteredAs"] = "Registered as {0}",
        ["Hotkeys.TakenBy"] = "{0} — another program is holding this key",
        ["Hotkeys.CannotRegister"] = "This key cannot be used as a hotkey",
        ["Hotkeys.ResetAll"] = "Reset all",
        ["Hotkeys.AllReset"] = "Control Panel keys reset",
        ["Hotkeys.ResetGlobal"] = "Reset",
        ["Hotkeys.GlobalReset"] = "Hotkeys reset",
        ["Hotkeys.GlobalOn"] = "Hotkeys on",
        ["Hotkeys.GlobalOff"] = "Hotkeys off",

        ["Guide.Search"] = "Search the guide",
        ["Guide.OpenWebTip"] = "Open the same guide as a web page",
        ["Guide.CopyDiagnostics"] = "Copy diagnostics",
        ["Guide.CopyDiagnosticsTip"] = "Copies the app version and the server's recent messages, for a message asking for help. Your Windows user name and supporter key are left out, and nothing is sent anywhere.",
        ["Guide.DiagnosticsCopied"] = "Diagnostics copied. Paste them into your message.",
        ["Guide.Missing"] = "The guide file could not be read. It ships with the app at backend\\docs\\USER_GUIDE.md."
    };

    private static readonly Dictionary<string, string> M5Th = new()
    {
        ["Hotkeys.Local"] = "คีย์ลัดหน้าคุมงาน",
        ["Hotkeys.LocalNote"] = "ใช้ได้ตอนที่แอปนี้อยู่หน้าสุด",
        ["Hotkeys.LocalHint"] = "แตะปุ่ม modifier เดี่ยวๆ (Alt, Ctrl, Shift) ได้ และเป็นค่าเริ่มต้นของปุ่มเปิด/ปิดแบนเนอร์ มันทำงานตอนปล่อยปุ่ม และเฉพาะตอนที่แตะปุ่มนั้นปุ่มเดียว Alt+Tab จึงยังสลับหน้าต่างได้โดยแบนเนอร์ไม่ดับ",
        ["Hotkeys.Global"] = "คีย์ลัด",
        ["Hotkeys.GlobalNote"] = "ใช้ได้ทุกที่ แม้ OBS หรือเกมจะอยู่หน้าสุด",
        ["Hotkeys.GlobalEnabled"] = "เปิดใช้งาน",
        ["Hotkeys.GlobalHint"] = "ชุดนี้ทำงานแม้ OBS หรือเกมจะอยู่หน้าสุด ต้องมี Ctrl, Alt, Shift หรือ Win ประกอบ และ Windows ให้สิทธิ์โปรแกรมที่ขอก่อน ปุ่มที่โปรแกรมอื่นจองไว้แล้วจะขึ้นสีแดง",
        ["Hotkeys.ToggleBanner"] = "แสดง / ซ่อนแบนเนอร์",
        ["Hotkeys.ToggleBannerNote"] = "ค่อยๆ จางแบนเนอร์ออกจากจอแล้วเรียกกลับมา",
        ["Hotkeys.PauseResume"] = "พัก / เดินนาฬิกาดราฟต์ต่อ",
        ["Hotkeys.PrevPhase"] = "เฟสดราฟต์ก่อนหน้า",
        ["Hotkeys.NextPhase"] = "เฟสดราฟต์ถัดไป",
        ["Hotkeys.Undo"] = "ย้อนพิคหรือแบนล่าสุด",
        ["Hotkeys.Change"] = "เปลี่ยน",
        ["Hotkeys.Default"] = "ค่าเริ่มต้น",
        ["Hotkeys.PressAKey"] = "กดปุ่มที่ต้องการ…",
        ["Hotkeys.NotSet"] = "ยังไม่ได้ตั้ง",
        ["Hotkeys.Cancelled"] = "ยกเลิกแล้ว",
        ["Hotkeys.NeedsModifier"] = "คีย์ลัดต้องมี Ctrl, Alt, Shift หรือ Win ประกอบ",
        ["Hotkeys.RegisteredAs"] = "จองไว้เป็น {0}",
        ["Hotkeys.TakenBy"] = "{0} — โปรแกรมอื่นจองปุ่มนี้อยู่",
        ["Hotkeys.CannotRegister"] = "ใช้ปุ่มนี้เป็นคีย์ลัดไม่ได้",
        ["Hotkeys.ResetAll"] = "คืนค่าทั้งหมด",
        ["Hotkeys.AllReset"] = "คืนค่าคีย์ลัดหน้าคุมงานแล้ว",
        ["Hotkeys.ResetGlobal"] = "คืนค่า",
        ["Hotkeys.GlobalReset"] = "คืนค่าคีย์ลัดแล้ว",
        ["Hotkeys.GlobalOn"] = "เปิดคีย์ลัดแล้ว",
        ["Hotkeys.GlobalOff"] = "ปิดคีย์ลัดแล้ว",

        ["Guide.Search"] = "ค้นหาในคู่มือ",
        ["Guide.OpenWebTip"] = "เปิดคู่มือชุดเดียวกันแบบหน้าเว็บ",
        ["Guide.CopyDiagnostics"] = "คัดลอกข้อมูลวินิจฉัย",
        ["Guide.CopyDiagnosticsTip"] = "คัดลอกเวอร์ชันของแอพและข้อความล่าสุดของเซิร์ฟเวอร์ ไว้แนบตอนขอความช่วยเหลือ ไม่มีชื่อผู้ใช้ Windows และคีย์ผู้สนับสนุน และไม่ถูกส่งไปไหน",
        ["Guide.DiagnosticsCopied"] = "คัดลอกข้อมูลวินิจฉัยแล้ว วางลงในข้อความได้เลย",
        ["Guide.Missing"] = "อ่านไฟล์คู่มือไม่ได้ ไฟล์นี้มากับโปรแกรมที่ backend\\docs\\USER_GUIDE.md"
    };
}
