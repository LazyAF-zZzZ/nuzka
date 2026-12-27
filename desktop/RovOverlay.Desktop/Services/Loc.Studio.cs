namespace RovOverlay.Desktop.Services;

// The Overlay screen (P3, the Overlay studio): looks, the pictures of every graphic, and the editor inside the app.
// Easy words: graphic, screen, look (never source, scene or state). "look" in Thai is หน้าตา, a set of colours.
public sealed partial class Loc
{
    private static readonly Dictionary<string, string> StudioEn = new()
    {
        ["Studio.Hint"] = "Pick one look for every graphic, then click a graphic to change it.",
        ["Studio.Taking"] = "Taking a picture…",
        ["Studio.EditTip"] = "Open this graphic's editor",
        ["Studio.Address"] = "Address for OBS",
        ["Studio.CopyAddress"] = "Copy address",
        ["Studio.Refresh"] = "Take the pictures again",
        ["Studio.Updating"] = "Updating the pictures…",
        ["Studio.AllGraphics"] = "← All graphics",
        ["Studio.OpenBrowser"] = "Open in browser",
        ["Studio.OpenBrowserTip"] = "The same editor in your web browser",
        ["Studio.InBrowserTitle"] = "The editor opened in your web browser",
        ["Studio.InBrowserBody"] = "This computer is missing Microsoft Edge WebView2, which Nuzka needs to show the editor here. Everything works the same in the browser. Installing \"Microsoft Edge WebView2 Runtime\" from Microsoft brings the editor into Nuzka.",

        ["Looks.Hint"] = "A look changes the colours of every graphic at once.",
        ["Looks.Save"] = "Save this look",
        ["Looks.SaveTip"] = "Keep the colours and styles on screen now as a look you can pick again",
        ["Looks.Import"] = "Import a look",
        ["Looks.ImportTip"] = "A look file, or a draft theme from Nuzka 3",
        ["Looks.Export"] = "Export",
        ["Looks.ExportTip"] = "Save the look on screen now as a file",
        ["Looks.Delete"] = "Delete this look",
        ["Looks.DeleteTitle"] = "Delete the look \"{0}\"?",
        ["Looks.DeleteBody"] = "The graphics keep the colours they have now. Only the saved look goes.",
        ["Looks.SavedName"] = "My look {0}",
        ["Looks.Saved"] = "Saved as \"{0}\".",
        ["Looks.Imported"] = "The look is in and on every graphic.",
        ["Looks.Exported"] = "The look is saved as a file.",
        ["Looks.FileFilter"] = "Nuzka look (*.json)|*.json",
        ["Looks.Unnamed"] = "Look",
        ["Look.coral"] = "Nuzka Coral",
        ["Look.neon"] = "Neon",
        ["Look.school"] = "School colours",
        ["Look.clean"] = "Clean white",
        ["Look.classic"] = "Nuzka classic",
    };

    private static readonly Dictionary<string, string> StudioTh = new()
    {
        ["Studio.Hint"] = "เลือกหน้าตาเดียวให้กราฟิกทุกอัน แล้วคลิกกราฟิกเพื่อแก้",
        ["Studio.Taking"] = "กำลังถ่ายภาพ…",
        ["Studio.EditTip"] = "เปิดหน้าแก้กราฟิกนี้",
        ["Studio.Address"] = "ที่อยู่สำหรับ OBS",
        ["Studio.CopyAddress"] = "คัดลอกที่อยู่",
        ["Studio.Refresh"] = "ถ่ายภาพใหม่",
        ["Studio.Updating"] = "กำลังอัปเดตภาพ…",
        ["Studio.AllGraphics"] = "← กราฟิกทั้งหมด",
        ["Studio.OpenBrowser"] = "เปิดในเบราว์เซอร์",
        ["Studio.OpenBrowserTip"] = "หน้าแก้เดียวกันในเว็บเบราว์เซอร์",
        ["Studio.InBrowserTitle"] = "เปิดหน้าแก้ในเว็บเบราว์เซอร์แล้ว",
        ["Studio.InBrowserBody"] = "เครื่องนี้ไม่มี Microsoft Edge WebView2 ที่ Nuzka ใช้แสดงหน้าแก้ในแอป ในเบราว์เซอร์ใช้ได้เหมือนกันทุกอย่าง ติดตั้ง \"Microsoft Edge WebView2 Runtime\" จาก Microsoft แล้วหน้าแก้จะมาอยู่ใน Nuzka",

        ["Looks.Hint"] = "หน้าตาเปลี่ยนสีของกราฟิกทุกอันพร้อมกัน",
        ["Looks.Save"] = "บันทึกหน้าตานี้",
        ["Looks.SaveTip"] = "เก็บสีและสไตล์ที่เห็นตอนนี้ไว้เป็นหน้าตาที่เลือกใหม่ได้",
        ["Looks.Import"] = "นำเข้าหน้าตา",
        ["Looks.ImportTip"] = "ไฟล์หน้าตา หรือธีมแถบดราฟต์จาก Nuzka 3",
        ["Looks.Export"] = "ส่งออก",
        ["Looks.ExportTip"] = "บันทึกหน้าตาที่เห็นตอนนี้เป็นไฟล์",
        ["Looks.Delete"] = "ลบหน้าตานี้",
        ["Looks.DeleteTitle"] = "ลบหน้าตา \"{0}\"?",
        ["Looks.DeleteBody"] = "กราฟิกยังใช้สีเดิมที่เห็นตอนนี้ ลบแค่หน้าตาที่บันทึกไว้",
        ["Looks.SavedName"] = "หน้าตาของฉัน {0}",
        ["Looks.Saved"] = "บันทึกเป็น \"{0}\" แล้ว",
        ["Looks.Imported"] = "นำเข้าหน้าตาแล้ว กราฟิกทุกอันเปลี่ยนตาม",
        ["Looks.Exported"] = "บันทึกหน้าตาเป็นไฟล์แล้ว",
        ["Looks.FileFilter"] = "หน้าตาของ Nuzka (*.json)|*.json",
        ["Looks.Unnamed"] = "หน้าตา",
        ["Look.coral"] = "Nuzka ปะการัง",
        ["Look.neon"] = "นีออน",
        ["Look.school"] = "สีโรงเรียน",
        ["Look.clean"] = "ขาวสะอาด",
        ["Look.classic"] = "Nuzka คลาสสิก",
    };
}
