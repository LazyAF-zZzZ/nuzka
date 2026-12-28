# Nuzka — User Guide / คู่มือการใช้งาน

This same guide is inside the app: press **Help** on the left rail. **Open in browser** there shows it as a web page
(`http://127.0.0.1:3100/guide`), which works offline too.
คู่มือชุดเดียวกันนี้อยู่ในโปรแกรมด้วย กด **ช่วยเหลือ** ที่แถบซ้าย ปุ่ม **เปิดในเบราว์เซอร์** ตรงนั้นเปิดเป็นหน้าเว็บ
(`http://127.0.0.1:3100/guide`) ใช้แบบออฟไลน์ได้เหมือนกัน

English first, Thai below it in every section.
แต่ละหัวข้อมีภาษาอังกฤษก่อน แล้วตามด้วยภาษาไทย

Everything runs on your own computer. No account, no internet needed.
ทุกอย่างทำงานในเครื่องของคุณเอง ไม่ต้องสมัครอะไร ไม่ต้องต่อเน็ต

---

## 1. Open the app / เปิดโปรแกรม

**EN**

1. Open **Nuzka 4** from the Start menu.
2. Leave it open while you stream: closing it takes the graphics off OBS.

The rail on the left, in work order: **Home · Event · Teams · Overlay · Live · Stats**.
At its foot: **Help · Support · Settings**, and the **Easy / Pro** switch.

- **Easy** (the default): bigger and simpler.
- **Pro**: fits more on screen and adds the expert tools. **Ctrl + K** opens a search box: type a screen, team or tournament name to jump there.

The **On air** panel on the right shows what is on air, the next match with **Put on air**, and the matches **Coming up**.

**Home** shows how far your setup is: **Event made → Two or more teams → Look picked → Graphics in OBS**.
Just looking? **Try with demo teams** makes a demo event; **Remove demo** takes it away. Your own events and teams stay.

**TH**

1. เปิด **Nuzka 4** จากเมนู Start
2. เปิดทิ้งไว้ตลอดเวลาที่ไลฟ์ ถ้าปิดโปรแกรม กราฟิกใน OBS จะหายไป

แถบซ้ายเรียงตามลำดับงาน: **หน้าแรก · การแข่ง · ทีม · Overlay · ไลฟ์ · สถิติ**
ด้านล่างสุด: **ช่วยเหลือ · สนับสนุน · ตั้งค่า** และสวิตช์ **ง่าย / โปร**

- **ง่าย** (ค่าเริ่มต้น): ตัวใหญ่ ใช้ง่าย
- **โปร**: เห็นได้มากกว่าในจอเดียว และมีเครื่องมือสำหรับคนคล่องแล้ว กด **Ctrl + K** เพื่อค้นหา พิมพ์ชื่อจอ ทีม หรือทัวร์นาเมนต์ แล้วกระโดดไปที่นั่นเลย

แผง **ออนแอร์** ด้านขวาบอกว่าอะไรกำลังออนแอร์ แมตช์ต่อไปพร้อมปุ่ม **ขึ้นออนแอร์** และ **แมตช์ถัดไป** ที่รออยู่

**หน้าแรก** บอกว่าเตรียมงานไปถึงไหนแล้ว: **สร้างการแข่งแล้ว → มีทีม 2 ทีมขึ้นไป → เลือกหน้าตาแล้ว → กราฟิกอยู่ใน OBS**
แค่อยากลองดู? กด **ลองด้วยทีมตัวอย่าง** จะได้งานตัวอย่าง กด **ลบงานตัวอย่าง** เพื่อเอาออก การแข่งและทีมของคุณเองยังอยู่ครบ

---

## 2. Put the graphics into OBS / เอากราฟิกใส่ OBS

**EN**

1. In OBS (28 or newer): **Tools → WebSocket Server Settings** → tick **Enable WebSocket server**. **Show Connect Info** shows the port and password.
2. In Nuzka: **Live → On air → Connect OBS**, with that port and password.
3. Press **Add all to OBS**. OBS gets a screen called **Nuzka** with every graphic at the right size. Graphics already there are updated, never doubled.

Not connected? Press **Copy the links instead** (or **Copy address** on a graphic in **Overlay**).
In OBS: **+ → Browser** → paste → the size shown. **Draft 1080p** is the draft bar; use **Draft 1440p** if your canvas is 2560×1440.

*Standings*, *Team list*, *Stats board*, *Head to head*, *Team picks & bans*, *Previous picks & bans* and the two *Team card* graphics:
tick **Refresh browser when scene becomes active** on each in OBS, so they animate in and show current numbers every time you cut to them.

Sound has its own screen: see **6. Sound effects**.

**TH**

1. ใน OBS (28 ขึ้นไป): **Tools → WebSocket Server Settings** → ติ๊ก **Enable WebSocket server** ส่วน **Show Connect Info** จะบอกพอร์ตและรหัสผ่าน
2. ใน Nuzka: **ไลฟ์ → ออนแอร์ → เชื่อม OBS** ใส่พอร์ตและรหัสผ่านนั้น
3. กด **เพิ่มทั้งหมดลง OBS** OBS จะได้จอชื่อ **Nuzka** พร้อมกราฟิกทุกตัวในขนาดที่ถูกต้อง ตัวที่มีอยู่แล้วจะถูกอัปเดต ไม่ซ้ำ

ยังไม่ได้เชื่อม? กด **คัดลอกลิงก์แทน** (หรือ **คัดลอกที่อยู่** ของกราฟิกในหน้า **Overlay**)
ใน OBS: **+ → Browser** → วาง → ตั้งขนาดตามที่บอกไว้ **Draft 1080p** คือแถบดราฟต์ ถ้า canvas เป็น 2560×1440 ให้ใช้ **Draft 1440p**

*Standings*, *Team list*, *Stats board*, *Head to head*, *Team picks & bans*, *Previous picks & bans* และ *Team card* ทั้งสองอัน:
ใน OBS ให้ติ๊ก **Refresh browser when scene becomes active** ทุกอัน จะได้เล่นอนิเมชันใหม่และได้ตัวเลขล่าสุดทุกครั้งที่ตัดเข้าจอนั้น

เสียงมีหน้าของตัวเอง ดูข้อ **6. เสียงเอฟเฟกต์**

---

## 3. Run a quick match / คุมแมตช์แบบเร็ว

For a single match that is not part of a tournament.
ใช้กับแมตช์เดี่ยวที่ไม่ได้อยู่ในทัวร์นาเมนต์

**EN**

**Live** has two tabs. **On air** is the draft board as **What viewers see**. **Control panel** is where you drive it:

- **Easy**: hero chips and one hero box. Type a hero name, Enter, then **Confirm hero**. To swap two picks, tap one hero, then the other pick. **+1 Won** ends a game.
- **Pro**: the full form below.

1. Go to **Live → Control panel**
2. Type the team names, or choose a saved team from **From registry**
3. Type the player names
4. During the draft, type hero names into **HERO PICK** and **BANS** — press Enter to put them on the board
5. **A pick takes one more step.** The hero appears on the overlay straight away, but
   silently: no sound, no animation, and **in grey**, so viewers can see it is not final.
   Press the gold ✓ next to it to lock it in. That is when the picture turns full colour,
   the pick sound and the animation play, and the draft moves on. Until then the teams can
   keep swapping heroes on screen and nothing is final. Bans are one step, as before
6. Use the **Draft Timer**: `START`, then `PREV` · `PAUSE`/`RESUME` (one button) · `NEXT`.
   `RESET` sits at the far end of that row, away from `START`
7. `Show` / `Hide` at the top hides the draft bar without removing the graphic in OBS
8. **When a game ends, press `+1` beside the winning team's score.** One press gives that side
   the point, records who won the game, keeps the draft with that game and puts the next game
   on the board. When a team reaches the wins it needs (2 in a Bo3, 3 in a Bo5), the app
   declares the series for them. Pressed it by mistake? Press `−1` beside that team's score: it takes the point back,
   clears that game's winner, reopens the series if that point had ended it, and puts the game back
   on the board with its draft and sides. It only undoes the most recent game, and it is greyed out
   when the score is 0. By hand, `<` on ROUND brings the game back, and
   the score box takes the point off. Typing in the score box only corrects the number; it
   never moves the board

**Team setup folds away by itself when the draft starts.** Names, logos, nicknames and lanes
are done by then, so the picks get the room. The **Team setup** button above the two teams
opens it again at any time. Sound levels are folded under **SOUND EFFECTS** at the bottom, with **Sound setup**.

In a tournament, when the game that decides the series is recorded, the panel shows
**SERIES OVER** with who won and the final score (for example *PSG Esports win the series 2–1*),
the next match that is ready to play and a **Put on air** button, so the
next match goes on air without a trip to the bracket. The **On air** panel on the right shows the same thing
from the other side: what is on air now, and the matches coming up.

**The teams swap sides every game.** When the round changes, the two teams trade places: the
team drawn first is blue in games 1, 3 and 5 and red in games 2 and 4. Names, logos, players,
score and each team's draft all move with the team, and the recorded drafts and statistics
stay with the right team. Going back a round puts that game's sides back. If the teams choose
their own side, untick **Swap sides each game** beside ROUND.

**ROUND**, at the right of the draft panel, is which game of the series you are on. `+1`
moves it on for you; `>` does the same without touching the score: the draft on the board is
filed away as that round and the board starts clean.
`<` goes back and puts the earlier draft on screen again, so a mis-click costs nothing. Those
filed rounds are what the *Previous picks & bans* graphic shows. While a tournament
match is on air the number is the game number of that series, so it stays in step with the score
by itself.

Bottom buttons: **UNDO** (last change), **SWITCH TEAMS** (swap sides), **CLEAR PICKS & BANS**, **RESET MATCH** (start over).

**TH**

**ไลฟ์** มีสองแท็บ **ออนแอร์** คือกระดานดราฟต์แบบ **สิ่งที่ผู้ชมเห็น** ส่วน **แผงควบคุม** คือที่คุมงาน:

- **ง่าย**: ปุ่มฮีโร่และช่องฮีโร่ช่องเดียว พิมพ์ชื่อฮีโร่ กด Enter แล้วกด **ยืนยันฮีโร่** จะสลับสองพิค แตะฮีโร่ตัวหนึ่ง แล้วแตะพิคอีกช่อง กด **+1 ชนะ** เมื่อจบเกม
- **โปร**: ฟอร์มเต็มตามข้างล่างนี้

1. ไปที่ **ไลฟ์ → แผงควบคุม**
2. พิมพ์ชื่อทีม หรือเลือกทีมที่บันทึกไว้จากช่อง **ดึงจากทะเบียน**
3. พิมพ์ชื่อผู้เล่น
4. ตอนดราฟต์ พิมพ์ชื่อฮีโร่ในช่อง **ฮีโร่ที่พิค** และ **แบน** แล้วกด Enter เพื่อวางลงกระดาน
5. **ช่องพิคมีอีกขั้นหนึ่ง** ฮีโร่จะขึ้นบน overlay ทันทีแต่ยังเงียบ ไม่มีเสียงและไม่มีอนิเมชัน
   และภาพจะเป็น **ขาวดำจาง ๆ** ให้คนดูรู้ว่ายังไม่ล็อก
   กดปุ่ม ✓ สีทองข้าง ๆ เพื่อยืนยัน ตอนนั้นแหละที่ภาพจะกลับมาเป็นสีเต็ม เสียงพิคกับอนิเมชันจะเล่น และดราฟต์ถึงจะไปเฟสถัดไป
   ก่อนกดยืนยัน ทีมยังสลับตัวไปมาบนจอได้เรื่อย ๆ โดยที่ยังไม่นับว่าล็อก ส่วนช่องแบนเหมือนเดิม กดครั้งเดียวจบ
6. ใช้ **นาฬิกาดราฟต์**: `เริ่ม` แล้วแถวล่างคือ `ก่อนหน้า` · `พัก`/`ไปต่อ` (ปุ่มเดียวกัน) · `ถัดไป`
   ปุ่ม `รีเซ็ต` อยู่ท้ายแถว ห่างจาก `เริ่ม`
7. ปุ่ม `แสดง` / `ซ่อน` ด้านบนใช้ซ่อนแถบดราฟต์โดยไม่ต้องปิดกราฟิกใน OBS
8. **จบเกมแล้ว กด `+1` ข้างคะแนนของทีมที่ชนะ** กดครั้งเดียว โปรแกรมจะให้แต้มฝั่งนั้น
   บันทึกว่าใครชนะเกมนี้ เก็บดราฟต์ไว้กับเกมนี้ และขึ้นเกมถัดไปบนกระดานให้เลย
   เมื่อทีมไหนชนะครบตามที่ต้องการ (Bo3 = 2 เกม, Bo5 = 3 เกม) โปรแกรมจะประกาศว่าทีมนั้นชนะซีรีส์ให้เอง
   กดผิด? กด `−1` ข้างคะแนนของทีมนั้น โปรแกรมจะถอนแต้ม ล้างผู้ชนะของเกมนั้น เปิดซีรีส์กลับมาถ้าแต้มนั้นเคยปิดซีรีส์
   และเอาเกมนั้นกลับขึ้นกระดานพร้อมดราฟต์และฝั่งเดิม ถอนได้เฉพาะเกมล่าสุด และกดไม่ได้เมื่อคะแนนเป็น 0
   ถ้าจะแก้เอง กด `<` ที่ รอบ เพื่อพาเกมกลับมา แล้วแก้แต้มในช่องคะแนน
   การพิมพ์ในช่องคะแนนแค่แก้ตัวเลข ไม่เลื่อนกระดาน

**ส่วนตั้งค่าทีมจะพับเก็บเองเมื่อเริ่มดราฟต์** ชื่อทีม โลโก้ ชื่อผู้เล่น และเลน ตั้งเสร็จไปแล้วตอนนั้น ช่องพิคจึงได้ที่เต็ม
กดปุ่ม **ตั้งค่าทีม** เหนือสองทีมเพื่อเปิดกลับมาได้ทุกเมื่อ ส่วนระดับเสียงพับไว้ใต้ **เสียงเอฟเฟกต์** ด้านล่าง พร้อมปุ่ม **ตั้งค่าเสียง**

ในทัวร์นาเมนต์ เมื่อบันทึกเกมที่ตัดสินซีรีส์ แผงจะขึ้นว่า **จบซีรีส์** พร้อมบอกว่าใครชนะและสกอร์ (เช่น *PSG Esports ชนะซีรีส์ 2–1*) คู่ถัดไปที่พร้อมเล่นและปุ่ม **ขึ้นออนแอร์**
เอาคู่ถัดไปขึ้นจอได้เลยโดยไม่ต้องกลับไปที่สายการแข่ง แผง **ออนแอร์** ด้านขวาก็แสดงเรื่องเดียวกันจากอีกฝั่ง
คือคู่ที่กำลังออนแอร์ และแมตช์ถัดไปที่รออยู่

**สองทีมสลับฝั่งกันทุกเกม** เมื่อเปลี่ยนรอบ ทีมจะสลับที่กันเอง ทีมที่ถูกจับสายเป็นทีมแรกอยู่ฝั่งน้ำเงินในเกมที่ 1, 3, 5
และฝั่งแดงในเกมที่ 2, 4 ชื่อ โลโก้ ผู้เล่น คะแนน และดราฟต์ของแต่ละทีมย้ายตามทีมไป ดราฟต์ที่บันทึกไว้และสถิติยังเป็นของทีมที่ถูกต้อง
ย้อนรอบกลับ ฝั่งของเกมนั้นก็กลับมาด้วย ถ้าให้ทีมเลือกฝั่งเอง ให้เอาติ๊ก **สลับฝั่งทุกเกม** ข้าง รอบ ออก

**รอบ** ที่มุมขวาของแผงดราฟต์ คือเกมที่เท่าไหร่ของซีรีส์ ปุ่ม `+1` เดินรอบให้เอง ส่วน `>` ทำแบบเดียวกันแต่ไม่แตะคะแนน ดราฟต์ที่อยู่บนกระดานจะถูกเก็บเป็นรอบนั้น
แล้วกระดานเริ่มใหม่ กด `<` เพื่อถอยกลับ ดราฟต์ของรอบก่อนจะกลับขึ้นมา กดผิดจึงไม่เสียอะไร รอบที่เก็บไว้เหล่านี้คือสิ่งที่ซอร์ส
*Previous picks & bans* เอาไปแสดง ถ้ากำลังออกอากาศแมตช์ของทัวร์นาเมนต์ เลขนี้คือเลขเกมของซีรีส์นั้น
มันจึงตรงกับคะแนนเองโดยไม่ต้องมาคอยตั้ง

ปุ่มด้านล่าง: **ย้อนกลับ** (ย้อนการแก้ล่าสุด), **สลับสองฝั่ง** (สลับฝั่ง), **ล้างพิคและแบน**, **ล้างแมตช์** (เริ่มใหม่ทั้งแมตช์)

---

## 4. Save teams once, use them everywhere / บันทึกทีมไว้ใช้ซ้ำ

**EN**

1. Go to **Teams → New team** (team cards in Easy, a table in Pro)
2. Fill in the name, tag, players, and a logo
3. Click **Create team**

Many teams at once? **Import from sheet**: copy the rows in Excel or Google Sheets (team, tag, then up to five players) and paste them in.

Saved teams appear in **From registry** on **Live → Control panel** and can be added to any tournament.

**TH**

1. ไปที่ **ทีม → สร้างทีม** (โหมดง่ายเป็นการ์ดทีม โหมดโปรเป็นตาราง)
2. ใส่ชื่อทีม แท็ก ผู้เล่น และโลโก้
3. กด **สร้างทีม**

มีหลายทีม? กด **นำเข้าจากตาราง** คัดลอกแถวใน Excel หรือ Google Sheets (ชื่อทีม แท็ก แล้วตามด้วยผู้เล่นไม่เกินห้าคน) แล้ววาง

ทีมที่บันทึกไว้จะโผล่ในช่อง **ดึงจากทะเบียน** ที่ **ไลฟ์ → แผงควบคุม** และเอาไปใส่ทัวร์นาเมนต์ไหนก็ได้

---

## 5. Run a tournament / จัดทัวร์นาเมนต์

**EN**

**Event** lists your tournaments (cards in Easy, a table in Pro).

1. **Event → New tournament** → name, format, series length → **Create**
2. Open it → **Add team** — pick saved teams, or create new ones here
3. Click **Open match session**, then **Draw matches**
4. Double-click a match, or press its play button, to put it on air — **Live** opens with both
   teams filled in. Or press **Put on air** in the **On air** panel
5. Type the scores into the bracket. Winners move to the next round by themselves
6. With four teams or more in a single elimination draw, a **Third place** section appears
   below the bracket. The two semifinal losers drop into it on their own

To delete a tournament: open it and click **Delete tournament**. This cannot be undone — the bracket and every saved draft go with it. Your teams stay.

**TH**

**การแข่ง** คือรายการทัวร์นาเมนต์ของคุณ (โหมดง่ายเป็นการ์ด โหมดโปรเป็นตาราง)

1. **การแข่ง → สร้างทัวร์นาเมนต์** → ชื่อ รูปแบบการแข่ง จำนวนเกมต่อคู่ → **สร้าง**
2. เปิดทัวร์นาเมนต์ → **เพิ่มทีม** — เลือกทีมที่บันทึกไว้ หรือสร้างทีมใหม่ตรงนั้นเลย
3. กด **เปิดสายการแข่ง** แล้วกด **จับสาย**
4. ดับเบิลคลิกที่คู่แข่ง หรือกดปุ่มเล่นบนคู่นั้น เพื่อเอาขึ้นจอ หน้า **ไลฟ์** จะเปิดพร้อมชื่อทีมทั้งสองฝั่งให้เลย
   หรือกด **ขึ้นออนแอร์** ในแผง **ออนแอร์** ก็ได้
5. กรอกคะแนนในสาย ผู้ชนะจะเลื่อนไปรอบถัดไปเอง
6. ถ้าเป็นแบบแพ้คัดออกและมีตั้งแต่สี่ทีมขึ้นไป จะมีส่วน **ชิงที่ 3** อยู่ใต้สาย
   ผู้แพ้จากรอบรองชนะเลิศสองคู่จะตกลงมาที่นัดนี้เอง

ถ้าจะลบทัวร์นาเมนต์: เข้าไปในทัวร์นาเมนต์แล้วกด **ลบทัวร์นาเมนต์** ลบแล้วกู้ไม่ได้ สายการแข่งกับดราฟต์ที่บันทึกไว้หายไปด้วย แต่ทีมในทะเบียนยังอยู่

---

## 6. Sound effects / เสียงเอฟเฟกต์

**EN**

Open **Overlay → Sound**, or **Live → Sound setup**.

1. Three slots: **Pick**, **Ban** and **Last 10 seconds**. Each one is **Nuzka sound**, **My file** or **Off**.
2. Your own sound: drop an mp3 or wav (up to 4 MB) on the slot, or click to choose one.
   **Play it here** plays on this computer only. **Test on stream** plays it through the graphic in OBS, so viewers hear it too.
3. **Which graphic plays the sound?** Pick one: **Draft 1080p** is recommended. Nuzka adds the sound to that graphic's OBS address for you.
4. **In OBS, check these once**: **Control audio via OBS** ticked, **Shutdown source when not visible** unticked, and the graphic is in your live screen.
   With OBS connected, **Fix in OBS for me** does all three.

Keep the **Last 10 seconds** sound short (under half a second): it plays once a second.

**Sound only reaches viewers while the graphic is live.** OBS only sends sound from the screen on air,
so the draft graphic must be in *that* screen. Keep Nuzka open too: closing it stops the graphics.

Hear nothing? Press **Check sound** on the Sound screen. The page **http://127.0.0.1:3100/sfx-test** also tells you what is wrong.

**TH**

เปิด **Overlay → เสียง** หรือ **ไลฟ์ → ตั้งค่าเสียง**

1. มีสามช่อง: **เลือก**, **แบน** และ **10 วินาทีสุดท้าย** แต่ละช่องเลือกได้ว่า **เสียงของ Nuzka**, **ไฟล์ของฉัน** หรือ **ปิด**
2. ใช้เสียงของคุณเอง: ลากไฟล์ mp3 หรือ wav (ไม่เกิน 4 MB) มาวางที่ช่อง หรือคลิกเพื่อเลือก
   **ฟังที่นี่** เล่นในเครื่องนี้เท่านั้น **ทดสอบบนสตรีม** เล่นผ่านกราฟิกใน OBS ผู้ชมจะได้ยินด้วย
3. **กราฟิกไหนเล่นเสียง** เลือกอันเดียว แนะนำ **Draft 1080p** Nuzka ใส่เสียงให้ในที่อยู่ OBS ของกราฟิกนั้นเอง
4. **ใน OBS ตรวจสามข้อนี้ครั้งเดียว**: ติ๊ก **Control audio via OBS** เอาติ๊ก **Shutdown source when not visible** ออก และกราฟิกอยู่ในจอที่ออกอากาศ
   ถ้าเชื่อม OBS แล้ว กด **แก้ใน OBS ให้เลย** จะทำให้ครบทั้งสามข้อ

เสียง **10 วินาทีสุดท้าย** ควรสั้น (ไม่เกินครึ่งวินาที) เพราะมันดังทุกวินาที

**เสียงจะถึงผู้ชมเฉพาะตอนที่กราฟิกออกอากาศอยู่** OBS ส่งเสียงเฉพาะจากจอที่ออกอากาศ
กราฟิกดราฟต์จึงต้องอยู่ในจอนั้นด้วย และต้องเปิด Nuzka ค้างไว้ ถ้าปิดโปรแกรม กราฟิกจะหยุดทำงาน

ไม่ได้ยินเสียงเลย? กด **ตรวจเสียง** ในหน้าเสียง หรือเปิด **http://127.0.0.1:3100/sfx-test** มันจะบอกว่าติดตรงไหน

---

## 7. Change how it looks / เปลี่ยนหน้าตา

**EN**

**Overlay** shows every OBS graphic as a picture.

- **Pick a look**: Nuzka Coral, Neon, School colours, Clean white or Nuzka classic. A look changes the colours of every graphic at once.
- **Save this look** keeps the colours and styles on screen now as a look you can pick again. Pro also has **Export**, which saves it as a file.
- **Click a graphic** to open its editor inside the app. Easy: click a part on the picture, then change its text, colour, picture, size or **Show on screen**. Pro: the full editor (**Layout** and **Style**: colours, fonts, text sizes, background images, textures). OBS follows every change at once.
- **Sound** opens the Sound screen (see **6**).

Import a look (a .json file someone shared, or a draft theme from Nuzka 3):

1. **Overlay → Import a look**
2. Pick the file.
3. Done: the look is in the list and on every graphic.
4. Back to Nuzka's own colours: pick **Nuzka classic**. It brings back the colours only. A draft theme from Nuzka 3 also moves the draft bar's parts and changes its fonts, and those stay. To put a part back, click the Draft graphic, click the part and press **Reset this part**.

**TH**

หน้า **Overlay** แสดงกราฟิกทุกอันสำหรับ OBS เป็นภาพ

- **เลือกหน้าตา**: Nuzka ปะการัง, นีออน, สีโรงเรียน, ขาวสะอาด หรือ Nuzka คลาสสิก หน้าตาเปลี่ยนสีของกราฟิกทุกอันพร้อมกัน
- **บันทึกหน้าตานี้** เก็บสีและสไตล์ที่เห็นตอนนี้ไว้เป็นหน้าตาที่เลือกใหม่ได้ โหมดโปรมี **ส่งออก** ด้วย บันทึกเป็นไฟล์
- **คลิกที่กราฟิก** เพื่อเปิดหน้าแก้ในแอป โหมดง่าย: คลิกชิ้นไหนก็ได้บนภาพ แล้วเปลี่ยน ข้อความ สี รูป ขนาด หรือ **แสดงบนจอ** โหมดโปร: หน้าแก้เต็ม (**ตำแหน่ง** และ **สไตล์**: สี ฟอนต์ ขนาดตัวหนังสือ ภาพพื้นหลัง พื้นผิว) OBS เปลี่ยนตามทันทีทุกครั้ง
- ปุ่ม **เสียง** เปิดหน้าเสียง (ดูข้อ **6**)

นำเข้าหน้าตา (ไฟล์ .json ที่มีคนแชร์มา หรือธีมแถบดราฟต์จาก Nuzka 3):

1. **Overlay → นำเข้าหน้าตา**
2. เลือกไฟล์
3. เสร็จ หน้าตาอยู่ในรายการ และกราฟิกทุกอันเปลี่ยนตาม
4. กลับไปใช้สีเดิมของ Nuzka: เลือก **Nuzka คลาสสิก** ปุ่มนี้คืนเฉพาะสี ธีมแถบดราฟต์จาก Nuzka 3 ยังย้ายชิ้นต่าง ๆ ของแถบดราฟต์และเปลี่ยนฟอนต์ด้วย ซึ่งจะยังอยู่ ถ้าจะคืนชิ้นไหน ให้คลิกกราฟิกดราฟต์ คลิกชิ้นนั้น แล้วกด **คืนค่าชิ้นนี้**

---

## 8. Keyboard shortcuts / คีย์ลัด

| Key / ปุ่ม | What it does | ทำอะไร |
|---|---|---|
| `Alt` | Show / hide the banner | ซ่อน/แสดงแถบ overlay |
| `Space` | Pause / resume the timer | หยุด/เดินเวลาต่อ |
| `←` `→` | Previous / next draft phase | ย้อน/ไปเฟสถัดไป |
| `Ctrl + Z` | Undo | ย้อนกลับ |
| `Enter` | Confirm the hero you typed | ยืนยันฮีโร่ที่พิมพ์ |
| `Esc` | Leave the box, or go back a page | ออกจากช่อง หรือย้อนกลับหน้าก่อนหน้า |
| `Ctrl + K` | Pro: search, jump to any screen, team or tournament by name | โหมดโปร: ค้นหา ไปที่จอ ทีม หรือทัวร์นาเมนต์ไหนก็ได้ด้วยชื่อ |

Change these in **Settings → Hotkeys**. They only work while the app window is in front — not while you are in OBS or in the game.

เปลี่ยนได้ที่ **ตั้งค่า → คีย์ลัด** คีย์ลัดชุดนี้ทำงานเฉพาะตอนที่หน้าต่างโปรแกรมอยู่ข้างหน้าเท่านั้น ไม่ทำงานตอนอยู่ใน OBS หรือในเกม

### Hotkeys / คีย์ลัด

**Hotkeys** work everywhere, even while you are in OBS or the game, and they are on from the start. They are at the top of **Settings → Hotkeys**; untick **Switched on** there if another program needs these keys. Each one needs Ctrl, Alt, Shift or Win.

**คีย์ลัด** ใช้ได้ทุกที่ แม้ตอนอยู่ใน OBS หรือในเกม และเปิดไว้ตั้งแต่แรก อยู่ด้านบนสุดของ **ตั้งค่า → คีย์ลัด** ถ้าโปรแกรมอื่นต้องใช้ปุ่มเหล่านี้ ให้เอาเครื่องหมายที่ **เปิดใช้งาน** ออก ทุกปุ่มต้องมี Ctrl, Alt, Shift หรือ Win ประกอบ

They cover the score and the rounds too, so a game can be ended without leaving OBS. They do exactly what the buttons beside the score and the round arrows do, and **Live** shows SERIES OVER the same way.

ใช้กับคะแนนและรอบได้ด้วย จบเกมได้โดยไม่ต้องออกจาก OBS ทำงานเหมือนปุ่มข้างคะแนนและลูกศรรอบทุกอย่าง และหน้า **ไลฟ์** ขึ้น **จบซีรีส์** ให้เหมือนกัน

| Default key / ปุ่มเริ่มต้น | What it does | ทำอะไร |
|---|---|---|
| `Ctrl + Alt + 1` | +1 blue side: the team on blue won the game | +1 ฝั่งน้ำเงิน: ทีมฝั่งน้ำเงินชนะเกมนี้ |
| `Ctrl + Alt + 2` | +1 red side | +1 ฝั่งแดง |
| `Ctrl + Alt + Q` | −1 blue side | −1 ฝั่งน้ำเงิน |
| `Ctrl + Alt + W` | −1 red side | −1 ฝั่งแดง |
| `Ctrl + Alt + A` / `S` | Previous / next round | รอบก่อนหน้า / รอบถัดไป |
| `Ctrl + Alt + E` / `R` | Previous / next draft phase | เฟสดราฟต์ก่อนหน้า / ถัดไป |
| `Ctrl + Alt + D` | Pause / resume the draft timer | พัก / เดินนาฬิกาดราฟต์ต่อ |
| `Ctrl + Alt + F` | Show / hide the banner | แสดง / ซ่อนแบนเนอร์ |
| `Ctrl + Alt + Z` | Undo the last pick or ban | ย้อนพิคหรือแบนล่าสุด |

Hold Ctrl + Alt with the left hand and every hotkey is in one block under your fingers, so the other hand stays on the mouse:

กด Ctrl + Alt ค้างไว้ด้วยมือซ้าย คีย์ลัดทุกปุ่มจะอยู่เป็นบล็อกเดียวใต้นิ้ว มืออีกข้างอยู่ที่เมาส์ได้ตลอด

```
 1  2         +1 blue / red
 Q  W   E  R  −1 blue / red        previous / next draft phase
 A  S   D  F  previous / next round   pause timer / show-hide banner
 Z            undo pick or ban
```

Blue is on the left and red on the right, like the screen; back is on the left and forward on the right. After updating from an earlier version, hotkeys are switched on, and keys still on the old defaults (Ctrl + Alt + H, Space and the arrows) move to this layout by themselves; keys you chose yourself stay as they are.

ซ้ายคือน้ำเงิน ขวาคือแดง เหมือนบนจอ และซ้ายคือถอยหลัง ขวาคือเดินหน้า หลังอัปเดตจากเวอร์ชันก่อน คีย์ลัดจะถูกเปิดให้ และปุ่มที่ยังเป็นค่าเริ่มต้นเดิม (Ctrl + Alt + H, Space และลูกศร) จะย้ายมาชุดนี้เอง ปุ่มที่ตั้งเองไว้จะไม่ถูกเปลี่ยน

Blue and red mean the side on screen when you press. Teams swap sides after every game, so after a +1 the team that just won is on the other side: to take that point back, press −1 for the side they are on now.

น้ำเงินกับแดงคือฝั่งบนจอตอนที่กด ทีมสลับฝั่งหลังจบทุกเกม หลังกด +1 ทีมที่เพิ่งชนะจึงย้ายไปอีกฝั่ง ถ้าจะถอนแต้มนั้น ให้กด −1 ของฝั่งที่ทีมนั้นอยู่ตอนนี้

---

## 9. When something looks wrong / เวลามีอะไรผิดปกติ

| Problem / อาการ | Try this / ลองทำแบบนี้ |
|---|---|
| Graphic not updating in OBS | Right-click it in OBS → **Refresh** |
| กราฟิกใน OBS ไม่อัปเดต | คลิกขวาที่กราฟิกใน OBS → **Refresh** |
| OBS will not connect | In OBS: **Tools → WebSocket Server Settings** → tick **Enable WebSocket server**; **Show Connect Info** gives the port and password |
| เชื่อม OBS ไม่ได้ | ใน OBS: **Tools → WebSocket Server Settings** → ติ๊ก **Enable WebSocket server** ส่วน **Show Connect Info** บอกพอร์ตและรหัสผ่าน |
| No sound | **Overlay → Sound**: press **Check sound**, or **Fix in OBS for me** |
| ไม่มีเสียง | **Overlay → เสียง**: กด **ตรวจเสียง** หรือ **แก้ใน OBS ให้เลย** |
| Sound plays twice | Two graphics have sound. Keep it on one (**Which graphic plays the sound?**). A graphic added to OBS earlier keeps its old address: delete it in OBS and add it again |
| เสียงดังซ้อนสองครั้ง | มีกราฟิกสองอันที่มีเสียง ให้เหลืออันเดียว (**กราฟิกไหนเล่นเสียง**) กราฟิกที่เพิ่มใน OBS ไว้ก่อนยังใช้ที่อยู่เดิม ให้ลบใน OBS แล้วเพิ่มใหม่ |
| Sound stops after switching screens | The draft graphic must be in the screen on air, and **Shutdown source when not visible** must be unticked |
| สลับจอแล้วเสียงหาย | กราฟิกดราฟต์ต้องอยู่ในจอที่ออกอากาศ และห้ามติ๊ก **Shutdown source when not visible** |
| Wrong teams on screen | Press **RESET MATCH**, or put the right match on air again |
| ทีมบนจอผิด | กด **ล้างแมตช์** หรือเอาแมตช์ที่ถูกขึ้นออนแอร์ใหม่ |
| Graphics in OBS still show Nuzka 3's data | **Live** says they still use Nuzka 3's address (port 3000): press **Replace them** |
| กราฟิกใน OBS ยังโชว์ข้อมูลของ Nuzka 3 | หน้า **ไลฟ์** จะบอกว่ายังใช้ที่อยู่ของ Nuzka 3 (พอร์ต 3000) กด **เปลี่ยนให้** |

---

## Stats / สถิติ

**EN**

**Stats** shows the event in pictures: **Games with a winner**, **Heroes used**, **Most picked heroes** and
**Most banned heroes**. Under them is the hero table: picks, bans and win rate for every hero.

**TH**

**สถิติ** แสดงภาพรวมของการแข่ง: **เกมที่มีผลแพ้ชนะ** **ฮีโร่ที่ถูกใช้** **ฮีโร่ที่ถูกเลือกมากที่สุด** และ
**ฮีโร่ที่ถูกแบนมากที่สุด** ข้างล่างเป็นตารางฮีโร่: พิค แบน และอัตราชนะของฮีโร่ทุกตัว

---

## Team statistics / สถิติของทีม

**EN**

Open a team (from **Teams**, or by clicking a team name anywhere) and switch to the
**Statistics** tab. Everything on it can be narrowed to one tournament with the dropdown at
the top; it shows all tournaments by default.

- **Series** and **games** won–lost, with win rates, and the **last 5 series** as W and L
- **On blue side / On red side**: won–lost on each side of the screen
- **Heroes picked**: how many games, the pick rate and the win rate with each hero
- **Banned by this team** and **banned against this team**
- **Record vs each opponent**: series and games against every team faced, and the last meeting
- **Player hero pools**: the heroes each player picked, and how often they won with them

Rates are out of the games whose draft was finished; win rates only count games with a
recorded winner (+1 records it). **Side records and player hero pools count from version
3.0.13 on.** Earlier games did not record which side a team actually played on screen or who
sat in which row, so they are left out of those two rather than guessed. Player pools use the
player names on **Live** at the time of the draft.

**TH**

เปิดหน้าทีม (จาก **ทีม** หรือกดชื่อทีมที่ไหนก็ได้) แล้วเลือกแท็บ **สถิติ** ทุกอย่างในแท็บนี้
เลือกให้ดูเฉพาะทัวร์นาเมนต์เดียวได้จากช่องด้านบน ปกติจะแสดงทุกทัวร์นาเมนต์

- **ซีรีส์** และ **เกม** ชนะ–แพ้ พร้อมอัตราชนะ และ **ซีรีส์ 5 คู่ล่าสุด** เป็น ช กับ พ
- **ฝั่งน้ำเงิน / ฝั่งแดง**: ชนะ–แพ้ ของแต่ละฝั่งบนจอ
- **ฮีโร่ที่เลือก**: กี่เกม อัตราการเลือก และอัตราชนะของฮีโร่แต่ละตัว
- **ฮีโร่ที่ทีมนี้แบน** และ **ฮีโร่ที่โดนแบนใส่**
- **สถิติกับคู่แข่งแต่ละทีม**: ซีรีส์และเกมกับทุกทีมที่เคยเจอ และนัดล่าสุด
- **ฮีโร่ของผู้เล่นแต่ละคน**: ฮีโร่ที่ผู้เล่นแต่ละคนเลือก และชนะบ่อยแค่ไหน

อัตราคิดจากเกมที่ดราฟต์ครบ ส่วนอัตราชนะนับเฉพาะเกมที่รู้ผลแพ้ชนะ (ปุ่ม +1 เป็นตัวบันทึก)
**สถิติฝั่งและฮีโร่ของผู้เล่นแต่ละคน นับตั้งแต่เวอร์ชัน 3.0.13** เกมก่อนหน้านั้นไม่ได้บันทึกว่าทีมเล่นฝั่งไหนบนจอจริง
หรือใครนั่งแถวไหน จึงไม่ถูกนับในสองส่วนนี้ แทนที่จะเดาเอา สถิติผู้เล่นใช้ชื่อผู้เล่นในหน้า **ไลฟ์** ตอนที่ดราฟต์

---

## Pick and ban history / ประวัติพิค-แบน

**EN**

Open a tournament (**Event**) and click **Pick / ban history** to see every draft played in that
event, newest first. Each game shows both teams with their five picks and four bans; the
team that won the game is in gold.

Two filters at the top:

- **Team** — only games that team played in
- **Find a hero** — only games where that hero was picked or banned, with the matching
  tiles outlined so you can see where in the draft it appeared

This is the record of what happened. The **Stats** screen answers the different question
of which heroes are picked and banned most across the event.

**TH**

เปิดทัวร์นาเมนต์ (**การแข่ง**) แล้วกด **ประวัติพิค/แบน** จะเห็นดราฟต์ทุกเกมที่เล่นในรายการนั้น
เรียงจากใหม่ไปเก่า แต่ละเกมแสดงทั้งสองทีม พร้อมพิคห้าตัวและแบนสี่ตัว
ทีมที่ชนะเกมนั้นจะเป็นสีทอง

มีตัวกรองสองอันด้านบน

- **ทีม** — เอาเฉพาะเกมที่ทีมนั้นลงเล่น
- **ค้นหาฮีโร่** — เอาเฉพาะเกมที่ฮีโร่ตัวนั้นถูกพิคหรือแบน และตีกรอบช่องที่ตรงให้ด้วย
  จะได้เห็นว่ามันอยู่ตรงไหนของดราฟต์

หน้านี้คือบันทึกว่าเกิดอะไรขึ้น ส่วนหน้า **สถิติ** ตอบคนละคำถาม
คือฮีโร่ตัวไหนถูกพิคถูกแบนมากที่สุดในรายการ

---

## Group standings and playoffs / ตารางคะแนนและรอบน็อกเอาต์

**EN**

For **Round robin** and **Group stage**, the tournament page shows a **Standings** table
that fills in as you record results — played, won, lost, game difference, points
(3 for a win).

1. Set **Teams through per group**; those rows highlight so you can see the cut line
2. Once every group match has a result, click **DRAW PLAYOFF**
3. The top teams go into a knockout bracket inside the same tournament — the group stage
   and its drafts are untouched

If two teams are level on every measure their rows are marked `=`, and the playoff will
refuse to draw. Settle those by your own rules and record the result first.

Add the **Standings** graphic to OBS to put the table on stream between games.

**TH**

รูปแบบ **พบกันหมด** และ **แบ่งกลุ่ม** หน้าทัวร์นาเมนต์จะมี **ตารางคะแนน**
ที่เติมเองเมื่อกรอกผล มีทั้งจำนวนนัด ชนะ แพ้ ผลต่างเกม และแต้ม (ชนะได้ 3)

1. ตั้ง **ผ่านเข้ารอบกลุ่มละ** กี่ทีม แถวที่ได้ไปต่อจะถูกไฮไลต์ให้เห็นเส้นตัด
2. เมื่อทุกนัดในกลุ่มมีผลครบแล้ว กด **จับสายรอบน็อกเอาต์**
3. ทีมหัวกลุ่มจะถูกวางลงสายน็อกเอาต์ในทัวร์นาเมนต์เดิม รอบแบ่งกลุ่มและดราฟต์ไม่ถูกแตะ

ถ้าสองทีมเท่ากันทุกตัวชี้วัด แถวนั้นจะมี `=` และโปรแกรมจะไม่ยอมจับสายให้
ให้ตัดสินด้วยกติกาของรายการเองแล้วกรอกผลก่อน

เพิ่มกราฟิก **Standings** ใน OBS เพื่อเอาตารางขึ้นจอระหว่างพักได้

---

## Head to head on stream / หัวต่อหัวบนจอ

**EN**

Add the **Head to head** graphic to OBS. It follows whatever match is on air, so one address
lasts the whole event. It shows how many series and games the two teams have won against
each other, and what each side picked and banned in their previous meetings.

All of it comes from drafts the app already recorded — there is nothing extra to fill in.

**TH**

เพิ่มกราฟิก **Head to head** ใน OBS มันจะตามคู่ที่กำลังออกอากาศเอง
ใช้ที่อยู่เดียวได้ทั้งงาน แสดงว่าสองทีมนี้เคยเจอกันแล้วใครชนะกี่ซีรีส์กี่เกม
และแต่ละฝั่งเคยหยิบหรือแบนตัวไหนใส่กันบ้าง

ทั้งหมดมาจากดราฟต์ที่โปรแกรมบันทึกไว้อยู่แล้ว ไม่ต้องกรอกอะไรเพิ่ม

---

## Team picks and bans on stream / ตัวที่แต่ละทีมหยิบและแบนบนจอ

**EN**

Add the **Team picks & bans** graphic to OBS. It looks exactly like Head to head and
follows the match on air the same way, but it counts a wider set of games: **everything
each team has played in this tournament**, not only the games the two of them played
against each other.

Use it for the first round, or any time the two teams have never met — Head to head is
blank in that situation, and this board is not. The number in the middle is how many games
each team has played in the event, and the line under it says so; it is not a score.

**TH**

เพิ่มกราฟิก **Team picks & bans** ใน OBS หน้าตาเหมือน Head to head ทุกอย่าง
และตามคู่ที่ออกอากาศเหมือนกัน ต่างกันตรงขอบเขตที่นับ: อันนี้นับ **ทุกเกมที่แต่ละทีม
ลงเล่นในรายการนี้** ไม่ใช่เฉพาะเกมที่สองทีมนี้เจอกันเอง

เหมาะกับรอบแรก หรือคู่ไหนก็ตามที่ยังไม่เคยเจอกันมาก่อน เพราะ Head to head จะว่างเปล่า
แต่กระดานนี้ยังมีข้อมูลขึ้น ตัวเลขตรงกลางคือจำนวนเกมที่แต่ละทีมลงเล่นในรายการนี้
มีบรรทัดกำกับไว้ข้างล่างแล้ว ไม่ใช่สกอร์

---

## Break scenes, VS, lower third and scoreboard / ฉากคั่นรายการ

**EN**

Six more graphics (on **Overlay**): **Starting soon**, **Be right back**,
**Ending**, **VS screen**, **Lower third** and **Scoreboard**. All take their teams, scores and
colours from the match on air, so teams that swap sides after a game swap here too.

The **SCENES AND LOWER THIRD** card at the bottom of **Live → Control panel** (Pro) drives them:

- **Lower third:** type a name, a role and a handle, press **Show**, press **Hide** when done. While it
  is on air the button reads **Update**, which swaps the text without taking the bar down. A bar with
  all three boxes empty never shows. **+ Add another card** adds more bars (up to four): each has its own
  Show/Hide and they stack from the bottom while on air, so two casters can be up together.
- **Countdown:** minutes (0.5 is 30 seconds), an optional label, **Start**. The Starting soon scene
  counts down and reads LIVE NOW at zero. Every open copy shows the same time. With OBS connected,
  **Live → On air** can switch OBS to another screen at zero (**When the countdown reaches 0, switch OBS to**).
- **Animated background:** six styles and twelve colour sets, or **Match the app colours**. **New layout**
  rearranges the same style. Lower **Quality** if OBS stutters on a slow computer.
- **Scene wording:** headlines for Starting soon, Be right back and Ending. Empty boxes use the standard wording.

**Colours are per page** on these six graphics: in each one's editor (**Overlay** → click it → **Style**) the blue, red, accent and text colours belong to that page only. Colours you leave alone follow the app colours; **×** puts one back, **Reset this page's colours** puts them all back. Starting soon, Be right back and Ending share one set.

Ending shows a WINNER tag for whichever team leads on score, and nothing while the score is level.
Each has its own editor (click it on **Overlay**), like the other graphics, and Oxanium and
Rajdhani are available in its font lists without installing anything.

**TH**

กราฟิกเพิ่มอีกหก (ในหน้า **Overlay**): **Starting soon**, **Be right back**, **Ending**,
**VS screen**, **Lower third** และ **Scoreboard** ทุกอันดึงทีม คะแนน และสีจากคู่ที่ออกอากาศ
ทีมสลับฝั่งหลังจบเกมก็สลับตามด้วย

การ์ด **ฉากคั่นรายการและแถบชื่อ** ท้าย **ไลฟ์ → แผงควบคุม** (โหมดโปร) สั่งทั้งหมด:

- **แถบชื่อ:** พิมพ์ชื่อ ตำแหน่ง ชื่อบัญชี กด **แสดง** แล้วกด **ซ่อน** เมื่อเสร็จ ระหว่างที่ขึ้นอยู่ ปุ่มจะเป็น
  **อัปเดต** ซึ่งเปลี่ยนข้อความโดยไม่ต้องเอาแถบลง ถ้าทั้งสามช่องว่าง แถบจะไม่ขึ้นเลย **+ เพิ่มแถบอีกอัน** เพิ่มได้สูงสุดสี่แถบ แต่ละแถบแสดง/ซ่อนแยกกัน และซ้อนจากล่างขึ้นบนตอนขึ้นพร้อมกัน เช่น ผู้บรรยายสองคน
- **นับถอยหลัง:** ใส่นาที (0.5 คือ 30 วินาที) ข้อความกำกับ (ไม่ใส่ก็ได้) แล้วกด **เริ่ม** ฉาก Starting soon
  นับถอยหลังและขึ้น LIVE NOW เมื่อถึงศูนย์ ทุกหน้าที่เปิดอยู่ขึ้นเวลาตรงกัน ถ้าเชื่อม OBS แล้ว
  **ไลฟ์ → ออนแอร์** สั่งให้ OBS เปลี่ยนจอเมื่อถึงศูนย์ได้ (**เมื่อนับถอยหลังถึง 0 ให้ OBS เปลี่ยนไปที่**)
- **พื้นหลังเคลื่อนไหว:** หกสไตล์ สิบสองชุดสี หรือ **ตามสีของแอพ** **สุ่มใหม่** จัดวางสไตล์เดิมใหม่
  ลด **คุณภาพ** ถ้า OBS กระตุกบนเครื่องที่ช้า
- **ข้อความบนฉาก:** หัวเรื่องของ Starting soon, Be right back และ Ending ช่องที่ว่างใช้ข้อความมาตรฐาน

**สีแยกรายหน้า** ในหกกราฟิกนี้: ในหน้าแก้ของแต่ละอัน (**Overlay** → คลิกที่กราฟิก → **สไตล์**) สีน้ำเงิน แดง สีเน้น และตัวอักษรเป็นของหน้านั้นหน้าเดียว สีที่ไม่ได้แตะจะตามสีของแอพ **×** คืนสีนั้นให้ตามแอพ **คืนสีของหน้านี้** คืนทั้งหมด Starting soon, Be right back และ Ending ใช้ชุดเดียวกัน

ฉาก Ending ขึ้นป้าย WINNER ให้ทีมที่นำอยู่ และไม่ขึ้นอะไรถ้าคะแนนเท่ากัน
ทุกอันมีหน้าแก้ของตัวเอง (คลิกที่กราฟิกในหน้า **Overlay**) เหมือนกราฟิกอื่น และเลือกฟอนต์
Oxanium กับ Rajdhani ได้เลยโดยไม่ต้องลงในเครื่อง

---

## Team card on stream / การ์ดทีมบนจอ

**EN**

Add the **Team card, blue side** and **Team card, red side** graphics to OBS. Each shows one
team: its series and game records with win rates, its record on each side, its last five
series, the heroes it picks most with the win rate for each, the heroes opponents ban
against it, and each player's favourite heroes.

The cards follow the match on air: the blue card always shows whichever team is on blue right
now, so when the teams swap sides after a game the two cards swap with them. While a
tournament match is on air they count that tournament; otherwise every tournament.

To pin one team, use `?team=<id>` instead of `?side=`, and add `&tournament=all` to count every
tournament. Side records and player heroes only count drafts made on version 3.0.13 or later.
A team typed in by hand on **Live**, rather than picked from the registry, has no card.

**TH**

เพิ่มกราฟิก **Team card, blue side** และ **Team card, red side** ใน OBS แต่ละอันแสดง
ทีมเดียว: ผลซีรีส์และเกมพร้อมอัตราชนะ ผลตอนเล่นแต่ละฝั่ง ผลซีรีส์ 5 คู่ล่าสุด ฮีโร่ที่หยิบ
บ่อยที่สุดพร้อมอัตราชนะของแต่ละตัว ฮีโร่ที่คู่แข่งแบนใส่ และฮีโร่ที่ผู้เล่นแต่ละคนใช้บ่อย

การ์ดตามคู่ที่ออกอากาศ: การ์ดฝั่งน้ำเงินจะแสดงทีมที่อยู่ฝั่งน้ำเงินตอนนี้เสมอ พอทีมสลับฝั่ง
หลังจบเกม การ์ดสองอันก็สลับตาม ระหว่างที่คู่ในทัวร์นาเมนต์ออกอากาศ จะนับเฉพาะรายการนั้น
ถ้าไม่มีคู่ออกอากาศ จะนับทุกรายการ

ถ้าจะล็อกไว้ทีมเดียว ให้ใช้ `?team=<id>` แทน `?side=` และเติม `&tournament=all` ถ้าจะนับทุกรายการ
สถิติฝั่งและฮีโร่ของผู้เล่นนับจากดราฟต์ตั้งแต่เวอร์ชัน 3.0.13 ทีมที่พิมพ์ชื่อเองบนหน้า **ไลฟ์**
โดยไม่ได้เลือกจากทะเบียนทีม จะไม่มีการ์ด

---

## Back up your work / สำรองข้อมูลของคุณ

**EN**

Everything lives on this computer only. There is no cloud copy, so if the machine dies,
the teams, brackets and every recorded draft go with it.

1. **Settings → General → BACKUP**
2. Click **Save a backup** — one file with everything: teams, logos, brackets, drafts,
   and imported fonts
3. Keep it somewhere that is not this PC. A backup on the same machine does not survive
   the machine

To bring it back, on a new PC or after a reinstall, click **Restore…** and pick the file.
It shows what is inside and asks before changing anything. Anything already on the machine
is kept — records already there are skipped, never overwritten.

Worth doing after the draw, and again at the end of each event day. The file is small.

**Automatic backups** (same place): Nuzka also saves a backup by itself about a minute after teams or
tournaments change, every 15 minutes, and each time it starts. Pick one in the list and press **Go back**
to return everything to that moment. What you have now is kept aside, never deleted.

**TH**

ข้อมูลทั้งหมดอยู่ในเครื่องนี้เครื่องเดียว ไม่มีสำเนาบนคลาวด์ ถ้าเครื่องพัง ทีม สายการแข่ง
และดราฟต์ที่บันทึกไว้ทั้งหมดจะหายไปด้วย

1. **ตั้งค่า → ทั่วไป → สำรองข้อมูล**
2. กด **บันทึกไฟล์สำรอง** จะได้ไฟล์เดียวที่มีทุกอย่าง ทั้งทีม โลโก้ สายการแข่ง ดราฟต์
   และฟอนต์ที่นำเข้า
3. เก็บไฟล์ไว้ที่อื่นที่ไม่ใช่เครื่องนี้ ไฟล์สำรองที่อยู่ในเครื่องเดียวกันจะหายไปพร้อมเครื่อง

เวลาจะเอากลับมา ไม่ว่าจะเครื่องใหม่หรือลงโปรแกรมใหม่ ให้กด **กู้คืน…** แล้วเลือกไฟล์
โปรแกรมจะแสดงให้ดูก่อนว่าในไฟล์มีอะไร แล้วค่อยถามยืนยัน ของที่มีอยู่ในเครื่องแล้วจะไม่ถูกแตะ
รายการที่ซ้ำจะถูกข้าม ไม่ใช่เขียนทับ

ควรทำหลังจับสาย และทำอีกครั้งตอนจบวันแข่ง ไฟล์เล็กมาก

**สำรองข้อมูลอัตโนมัติ** (ที่เดียวกัน): Nuzka สำรองให้เองประมาณหนึ่งนาทีหลังทีมหรือทัวร์นาเมนต์เปลี่ยน
ทุก 15 นาที และทุกครั้งที่เปิดโปรแกรม เลือกชุดในรายการแล้วกด **ย้อนกลับ** ทุกอย่างจะกลับไปที่จุดนั้น
ข้อมูลตอนนี้จะถูกเก็บแยกไว้ ไม่ถูกลบ

---

## Coming from Nuzka 3 or version 2 / ย้ายมาจาก Nuzka 3 หรือเวอร์ชัน 2

**EN**

**Nuzka 3**: **Settings → NUZKA 3 → Bring my events from Nuzka 3**. Teams, tournaments, design, themes, fonts,
sounds and supporter key come across. Nuzka 3's own files are only read, never changed. **Undo import** puts Nuzka 4
back as it was. Nuzka 4's graphics use a new address: **Live** offers **Replace them** for graphics still on Nuzka 3's.

**Version 2**: save a backup in v2, then **Restore…** it here (**Settings → General → BACKUP**). Teams, tournaments,
brackets and recorded drafts come across; logos, colours, sound levels and hotkeys do not.

**TH**

**Nuzka 3**: **ตั้งค่า → NUZKA 3 → ย้ายงานของฉันมาจาก Nuzka 3** ย้ายทีม ทัวร์นาเมนต์ ดีไซน์ ธีม ฟอนต์ เสียง
และคีย์ผู้สนับสนุนมาให้ ไฟล์ของ Nuzka 3 ถูกอ่านอย่างเดียว ไม่ถูกแก้ ปุ่ม **ยกเลิกการย้าย** พา Nuzka 4 กลับไปเหมือนเดิม
กราฟิกของ Nuzka 4 ใช้ที่อยู่ใหม่ หน้า **ไลฟ์** มีปุ่ม **เปลี่ยนให้** สำหรับกราฟิกที่ยังใช้ที่อยู่ของ Nuzka 3

**เวอร์ชัน 2**: กดสำรองข้อมูลในเวอร์ชัน 2 แล้วกด **กู้คืน…** ที่นี่ (**ตั้งค่า → ทั่วไป → สำรองข้อมูล**)
ทีม ทัวร์นาเมนต์ สายการแข่ง และดราฟต์ที่บันทึกไว้จะย้ายมา ส่วนโลโก้ สี ระดับเสียง และคีย์ลัดไม่ย้าย

---

## Settings / ตั้งค่า

**EN**

**Settings** has two tabs.

- **General**: language, **Easy or Pro**, **Text size** (100 / 125 / 150 %), supporter key, backups, heroes you added
  (**Add hero**: a new hero shows straight away, no update needed), **Bring my events from Nuzka 3**, and updates.
  Pro also shows which versions to get, the server and its log.
- **Hotkeys**: the keys from **8. Keyboard shortcuts**.

**Help** is this guide, with a search box, **Copy diagnostics** (for a message asking for help; nothing is sent anywhere)
and **Open in browser**.

**TH**

**ตั้งค่า** มีสองแท็บ

- **ทั่วไป**: ภาษา **ง่ายหรือโปร** **ขนาดตัวอักษร** (100 / 125 / 150 %) คีย์ผู้สนับสนุน สำรองข้อมูล ฮีโร่ที่เพิ่มเอง
  (**เพิ่มฮีโร่**: ฮีโร่ใหม่ขึ้นทันที ไม่ต้องรออัปเดต) **ย้ายงานของฉันมาจาก Nuzka 3** และอัปเดต
  โหมดโปรมีเลือกรับเวอร์ชันแบบไหน รายละเอียดเซิร์ฟเวอร์ และบันทึกของเซิร์ฟเวอร์ด้วย
- **คีย์ลัด**: ปุ่มลัดในข้อ **8. คีย์ลัด**

**ช่วยเหลือ** คือคู่มือนี้ มีช่องค้นหา ปุ่ม **คัดลอกข้อมูลวินิจฉัย** (ไว้แนบตอนขอความช่วยเหลือ ไม่ถูกส่งไปไหน)
และ **เปิดในเบราว์เซอร์**

---

## Where your files are / ไฟล์ของคุณอยู่ที่ไหน

| What / อะไร | Where / ที่ไหน |
|---|---|
| Sounds / เสียง | `%APPDATA%\Nuzka4\sounds` (Sound screen: **Open sounds folder** / หน้าเสียง: **เปิดโฟลเดอร์เสียง**) |
| Teams, tournaments / ทีม ทัวร์นาเมนต์ | `%APPDATA%\Nuzka4\data` |
| Logos, backgrounds / โลโก้ ภาพพื้นหลัง | `%APPDATA%\Nuzka4\media` |

Back these up by copying the folders. Nothing is stored online.
สำรองข้อมูลด้วยการก๊อปโฟลเดอร์พวกนี้ไปเก็บไว้ ไม่มีอะไรถูกเก็บบนออนไลน์
