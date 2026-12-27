namespace RovOverlay.Desktop.Services;

// Nuzka 4 as its own app: "Bring my events from Nuzka 3", its undo, the new OBS addresses and the
// message when Nuzka 3 is open too (Services/Nuzka3Import.cs).
public sealed partial class Loc
{
    private static readonly Dictionary<string, string> Nuzka4En = new()
    {
        ["N3.Section"] = "NUZKA 3",
        ["N3.Hint"] = "Bring your teams, tournaments, design, themes, fonts, sounds and supporter key from Nuzka 3. Nuzka 3's own files are only read, never changed, so Nuzka 3 keeps working exactly as before.",
        ["N3.Bring"] = "Bring my events from Nuzka 3",
        ["N3.ChooseFolder"] = "Choose folder…",
        ["N3.ChooseTitle"] = "Choose the Nuzka 3 folder (the one holding data and media)",
        ["N3.Undo"] = "Undo import",
        ["N3.OfferTitle"] = "Bring your events from Nuzka 3?",
        ["N3.OfferBody"] = "Nuzka 3 is on this computer. Nuzka 4 can copy your teams, tournaments, design, themes, fonts, sounds and supporter key, so you carry on where you left off.",
        ["N3.LaterHint"] = "You can also do it later from Settings → Nuzka 3.",
        ["N3.Safe"] = "Nuzka 3's files are only read, never changed. Undo import in Settings puts Nuzka 4 back as it was.",
        ["N3.Found"] = "Found in Nuzka 3: {0} teams, {1} tournaments, {2} matches.",
        ["N3.Fill"] = "Nuzka 4 has no events yet, so it becomes an exact copy. Its server restarts for a moment.",
        ["N3.Merge"] = "Nuzka 4 already has events, so only what it doesn't have is added. Nothing here is changed or replaced. Already here: {0} teams, {1} tournaments.",
        ["N3.ConfirmTitle"] = "Bring these events into Nuzka 4?",
        ["N3.Done"] = "Your events from Nuzka 3 are here.",
        ["N3.Failed"] = "The import did not finish: {0}",
        ["N3.NoData"] = "No Nuzka 3 data was found on this computer. Use Choose folder… if it is somewhere else.",
        ["N3.UndoTitle"] = "Undo the import from Nuzka 3?",
        ["N3.UndoBody"] = "Nuzka 4 goes back to how it was just before the import, {0}. Anything changed since then goes too. Nothing is deleted: what is taken away is kept in the backups folder.",
        ["N3.UndoNothing"] = "There is no import to undo.",
        ["N3.UndoDone"] = "The import is undone.",
        ["N3.ObsTitle"] = "Your OBS sources need the new addresses",
        ["N3.ObsBody"] = "Nuzka 4's graphics are on port {0}, Nuzka 3's on 3000. In each OBS browser source, paste the new address from the list (the copy button), or an old graphic stays on screen showing Nuzka 3's data.",
        ["N3.ShowObs"] = "Show the addresses",
        ["N3.OpenTitle"] = "Nuzka 3 is open",
        ["N3.OpenHotkeys"] = "Its hotkeys will drive Nuzka 3, not this app. Please close Nuzka 3.",
        ["N3.CloseFirst"] = "Please close Nuzka 3 first, so its files are copied in one piece.",
        ["N3.Closed"] = "I closed it",
        ["N3.KeepBoth"] = "Keep both",
        ["N3.KeptBoth"] = "Close Nuzka 3, then try again.",
    };

    private static readonly Dictionary<string, string> Nuzka4Th = new()
    {
        ["N3.Section"] = "NUZKA 3",
        ["N3.Hint"] = "ย้ายทีม ทัวร์นาเมนต์ ดีไซน์ ธีม ฟอนต์ เสียง และคีย์ผู้สนับสนุนมาจาก Nuzka 3 ไฟล์ของ Nuzka 3 ถูกอ่านอย่างเดียว ไม่ถูกแก้ Nuzka 3 จึงใช้งานได้เหมือนเดิมทุกอย่าง",
        ["N3.Bring"] = "ย้ายงานของฉันมาจาก Nuzka 3",
        ["N3.ChooseFolder"] = "เลือกโฟลเดอร์…",
        ["N3.ChooseTitle"] = "เลือกโฟลเดอร์ของ Nuzka 3 (โฟลเดอร์ที่มี data และ media)",
        ["N3.Undo"] = "ยกเลิกการย้าย",
        ["N3.OfferTitle"] = "ย้ายงานมาจาก Nuzka 3 ไหม?",
        ["N3.OfferBody"] = "เครื่องนี้มี Nuzka 3 อยู่ Nuzka 4 คัดลอกทีม ทัวร์นาเมนต์ ดีไซน์ ธีม ฟอนต์ เสียง และคีย์ผู้สนับสนุนมาได้ ทำงานต่อจากเดิมได้เลย",
        ["N3.LaterHint"] = "ทำทีหลังก็ได้ ที่ ตั้งค่า → Nuzka 3",
        ["N3.Safe"] = "ไฟล์ของ Nuzka 3 ถูกอ่านอย่างเดียว ไม่ถูกแก้ ปุ่ม ยกเลิกการย้าย ในตั้งค่าพา Nuzka 4 กลับไปเหมือนเดิม",
        ["N3.Found"] = "เจอใน Nuzka 3: {0} ทีม {1} ทัวร์นาเมนต์ {2} แมตช์",
        ["N3.Fill"] = "Nuzka 4 ยังไม่มีงาน จึงกลายเป็นสำเนาที่ตรงกันทุกอย่าง เซิร์ฟเวอร์จะเริ่มใหม่สักครู่",
        ["N3.Merge"] = "Nuzka 4 มีงานอยู่แล้ว จึงเพิ่มเฉพาะที่ยังไม่มี ไม่มีอะไรถูกแก้หรือแทนที่ มีอยู่แล้ว: {0} ทีม {1} ทัวร์นาเมนต์",
        ["N3.ConfirmTitle"] = "ย้ายงานพวกนี้เข้า Nuzka 4 ไหม?",
        ["N3.Done"] = "งานจาก Nuzka 3 มาอยู่ที่นี่แล้ว",
        ["N3.Failed"] = "ย้ายไม่สำเร็จ: {0}",
        ["N3.NoData"] = "ไม่เจอข้อมูล Nuzka 3 ในเครื่องนี้ ถ้าอยู่ที่อื่นให้กด เลือกโฟลเดอร์…",
        ["N3.UndoTitle"] = "ยกเลิกการย้ายจาก Nuzka 3 ไหม?",
        ["N3.UndoBody"] = "Nuzka 4 จะกลับไปเหมือนก่อนย้าย ({0}) อะไรที่แก้หลังจากนั้นจะหายไปด้วย ไม่มีอะไรถูกลบ สิ่งที่เอาออกถูกเก็บไว้ในโฟลเดอร์สำรอง",
        ["N3.UndoNothing"] = "ไม่มีการย้ายให้ยกเลิก",
        ["N3.UndoDone"] = "ยกเลิกการย้ายแล้ว",
        ["N3.ObsTitle"] = "source ใน OBS ต้องใช้ที่อยู่ใหม่",
        ["N3.ObsBody"] = "กราฟิกของ Nuzka 4 อยู่ที่พอร์ต {0} ของ Nuzka 3 อยู่ที่ 3000 ใน browser source แต่ละอันของ OBS ให้วางที่อยู่ใหม่จากรายการ (ปุ่มคัดลอก) ไม่อย่างนั้นกราฟิกเก่าจะค้างอยู่บนจอและแสดงข้อมูลของ Nuzka 3",
        ["N3.ShowObs"] = "ดูที่อยู่",
        ["N3.OpenTitle"] = "Nuzka 3 เปิดอยู่",
        ["N3.OpenHotkeys"] = "ปุ่มลัดจะไปสั่ง Nuzka 3 ไม่ใช่แอปนี้ กรุณาปิด Nuzka 3",
        ["N3.CloseFirst"] = "กรุณาปิด Nuzka 3 ก่อน ไฟล์จะได้ถูกคัดลอกครบในทีเดียว",
        ["N3.Closed"] = "ปิดแล้ว",
        ["N3.KeepBoth"] = "เปิดไว้ทั้งคู่",
        ["N3.KeptBoth"] = "ปิด Nuzka 3 แล้วลองอีกครั้ง",
    };
}
