using System;
using System.Diagnostics;
using System.Linq;
using System.Speech.Recognition;
using System.Threading;

// Listens on the default microphone for one phrase only, using Windows' offline recognizer.
// Prints "wake" when it hears it. No audio is stored or sent anywhere.
static class CikListen {
    static readonly string[] Phrases = { "hey chick", "hi chick", "hey cheek", "hai chick", "okay chick" };
    const float Threshold = 0.78f;

    static int Main(string[] args) {
        RecognizerInfo info = null;
        try {
            var all = SpeechRecognitionEngine.InstalledRecognizers();
            info = all.FirstOrDefault(r => r.Culture.Name == "en-US") ?? all.FirstOrDefault();
        } catch { }
        if (info == null) { Say("unsupported"); return 2; }
        using (var engine = new SpeechRecognitionEngine(info)) {
            var wake = new Grammar(new GrammarBuilder(new Choices(Phrases)) { Culture = info.Culture }) { Name = "wake" };
            engine.LoadGrammar(wake);
            // Ordinary speech is matched by dictation instead, so it is not mistaken for the phrase.
            try { engine.LoadGrammar(new DictationGrammar { Name = "other" }); } catch { }
            if (args.Length > 1 && args[0] == "emulate") {
                engine.SetInputToNull();
                var result = engine.EmulateRecognize(args[1]);
                Say(Heard(result) ? "wake" : "none");
                return 0;
            }
            int parent = args.Length > 1 && args[0] == "listen" ? ParseInt(args[1]) : 0;
            engine.SpeechRecognized += (sender, e) => { if (Heard(e.Result)) Say("wake"); };
            try { engine.SetInputToDefaultAudioDevice(); } catch { Say("no-microphone"); return 3; }
            engine.RecognizeAsync(RecognizeMode.Multiple);
            Say("ready");
            while (true) {
                Thread.Sleep(2000);
                if (parent > 0 && !Alive(parent)) return 0;
            }
        }
    }

    static bool Heard(RecognitionResult result) {
        return result != null && result.Grammar != null && result.Grammar.Name == "wake" && result.Confidence >= Threshold;
    }
    static int ParseInt(string value) { int number; return int.TryParse(value, out number) ? number : 0; }
    static bool Alive(int pid) {
        try { return !Process.GetProcessById(pid).HasExited; } catch { return false; }
    }
    static void Say(string line) { Console.Out.WriteLine(line); Console.Out.Flush(); }
}
