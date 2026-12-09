import SwiftUI
import WidgetKit

// Written by the app (App.js, updateWidget) through the shared App Group.
private let appGroup = "group.com.dhvyas.kemcho"

struct TodayPhrase: Codable {
    var english: String
    var roman: String
    var lang: String
    var teacher: String
    var emoji: String
    var streak: Int

    static let placeholder = TodayPhrase(
        english: "How are you?", roman: "Kemon acho?", lang: "Bengali", teacher: "Sohini", emoji: "👋", streak: 0)

    static func load() -> TodayPhrase? {
        guard let data = UserDefaults(suiteName: appGroup)?.data(forKey: "today") else { return nil }
        return try? JSONDecoder().decode(TodayPhrase.self, from: data)
    }
}

struct PhraseEntry: TimelineEntry {
    let date: Date
    let phrase: TodayPhrase?
}

struct PhraseProvider: TimelineProvider {
    func placeholder(in context: Context) -> PhraseEntry {
        PhraseEntry(date: .now, phrase: .placeholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (PhraseEntry) -> Void) {
        completion(PhraseEntry(date: .now, phrase: TodayPhrase.load() ?? .placeholder))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<PhraseEntry>) -> Void) {
        // The app reloads the widget whenever the phrase changes; this is only a fallback refresh.
        let next = Calendar.current.date(byAdding: .hour, value: 6, to: .now) ?? .now
        completion(Timeline(entries: [PhraseEntry(date: .now, phrase: TodayPhrase.load())], policy: .after(next)))
    }
}

struct PhraseView: View {
    @Environment(\.widgetFamily) private var family
    let entry: PhraseEntry

    private func langColor(_ lang: String) -> Color {
        lang == "Gujarati" ? Color("Gujarati") : Color("Bengali")
    }

    var body: some View {
        if let p = entry.phrase {
            switch family {
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Text(p.roman).font(.headline).lineLimit(1)
                    Text(p.english).font(.caption).lineLimit(1)
                }
            default:
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(p.emoji).font(.title3)
                        Spacer()
                        if p.streak > 0 {
                            Text("\(p.streak) 🔥").font(.caption2.weight(.semibold)).foregroundStyle(Color("Muted"))
                        }
                    }
                    Spacer(minLength: 0)
                    Text(p.english)
                        .font(.system(.footnote, design: .serif).weight(.semibold))
                        .foregroundStyle(Color("Ink"))
                        .lineLimit(2)
                    Text(p.roman)
                        .font(.system(family == .systemSmall ? .title3 : .title2, design: .serif).weight(.bold))
                        .foregroundStyle(langColor(p.lang))
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                    Text("\(p.teacher)'s \(p.lang)")
                        .font(.caption2)
                        .foregroundStyle(Color("Muted"))
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Text("💌").font(.title2)
                Spacer(minLength: 0)
                Text("Open Mishti Vaat to see today's phrase")
                    .font(.system(.footnote, design: .serif).weight(.semibold))
                    .foregroundStyle(Color("Ink"))
            }
        }
    }
}

struct KemChoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "KemChoWidget", provider: PhraseProvider()) { entry in
            PhraseView(entry: entry)
                .containerBackground(Color("$widgetBackground"), for: .widget)
        }
        .configurationDisplayName("Today's phrase")
        .description("The phrase you two are learning today.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

@main
struct KemChoWidgetBundle: WidgetBundle {
    var body: some Widget {
        KemChoWidget()
    }
}
