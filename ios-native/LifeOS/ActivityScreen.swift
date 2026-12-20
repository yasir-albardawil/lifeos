import SwiftUI

struct WorkoutRow: View {
    let item: Workout
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: item.kind.symbol).font(.title3).foregroundStyle(Palette.accent)
                .frame(width: 42, height: 42).background(Palette.accent.opacity(0.10), in: RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 4) {
                Text(LocalizedStringKey(item.kind.label)).font(.headline)
                Text(item.date, format: .dateTime.day().month(.abbreviated).year()).font(.caption).foregroundStyle(.secondary)
                if !item.note.isEmpty { Text(item.note).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
            }
            Spacer(minLength: 6)
            VStack(alignment: .trailing, spacing: 4) {
                Text(formatted(item.km, digits: 2) + " km").font(.subheadline.bold())
                Text(formatted(item.minutes) + " min").font(.caption).foregroundStyle(.secondary)
                if let pace = item.pace { Text(Metrics.paceLabel(pace) + " min/km").font(.caption2).foregroundStyle(.secondary) }
                if let speed = item.speed { Text(formatted(speed) + " km/h").font(.caption2).foregroundStyle(.secondary) }
                if let bpm = item.bpm { Text(formatted(bpm, digits: 0) + " bpm").font(.caption2).foregroundStyle(.secondary) }
                if let calories = item.calories { Text(formatted(calories, digits: 0) + " kcal").font(.caption2).foregroundStyle(.secondary) }
            }.monospacedDigit()
        }.padding(.vertical, 5).accessibilityElement(children: .combine)
    }
}
struct ActivityScreen: View {
    @ObservedObject var store: LifeStore
    @Binding var source: Origin
    @State private var selected: Workout?
    @State private var filter: WorkoutKind?
    @State private var error = false
    @State private var remove: Workout?
    private var rows: [Workout] {
        store.workouts(source).filter { filter == nil || $0.kind == filter }
    }
    var body: some View {
        List {
            Section { SourcePicker(source: $source) }
            if store.locked { Section { StorageBanner(store: store) } }
            Section {
                Picker("Activity type", selection: $filter) {
                    Text("All activities").tag(nil as WorkoutKind?)
                    ForEach(WorkoutKind.allCases) { kind in Text(LocalizedStringKey(kind.label)).tag(Optional(kind)) }
                }
            }
            Section("Activity log") {
                if rows.isEmpty { Text("No workouts yet").foregroundStyle(.secondary) }
                ForEach(rows) { item in
                    if item.origin == .manual {
                        Button { selected = item } label: { WorkoutRow(item: item) }
                            .buttonStyle(.plain).accessibilityIdentifier("workoutRow")
                            .swipeActions {
                                Button(role: .destructive) { remove = item } label: { Label("Delete", systemImage: "trash") }
                            }
                    } else {
                        WorkoutRow(item: item)
                    }
                }
            }
        }.navigationTitle("Activity")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { selected = Workout() } label: { Label("Add activity", systemImage: "plus") }
                        .accessibilityIdentifier("addActivity")
                        .disabled(store.locked)
                }
            }
            .sheet(item: $selected) { item in
                WorkoutEditor(item: item) { updated in try store.saveWorkout(updated); source = .manual }
            }
            .confirmationDialog("Delete activity?", isPresented: Binding(get: { remove != nil }, set: { if !$0 { remove = nil } })) {
                Button("Delete", role: .destructive) {
                    if let item = remove {
                        do { try store.deleteWorkout(item.id) } catch { self.error = true }
                    }
                    remove = nil
                }
            }.alert("Unable to save changes.", isPresented: $error) { Button("OK", role: .cancel) {} }
    }
}
struct WorkoutEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State private var row: Workout
    @State private var minutes: String
    @State private var km: String
    @State private var calories: String
    @State private var bpm: String
    @State private var error = false
    let save: (Workout) throws -> Void
    init(item: Workout, save: @escaping (Workout) throws -> Void) {
        _row = State(initialValue: item)
        _minutes = State(initialValue: item.minutes > 0 ? editText(item.minutes) : "")
        _km = State(initialValue: item.km > 0 ? editText(item.km) : "")
        _calories = State(initialValue: editText(item.calories))
        _bpm = State(initialValue: editText(item.bpm))
        self.save = save
    }
    var body: some View {
        NavigationStack {
            Form {
                Section("Workout") {
                    Picker("Activity type", selection: $row.kind) {
                        ForEach(WorkoutKind.allCases) { kind in
                            Label(LocalizedStringKey(kind.label), systemImage: kind.symbol).tag(kind)
                        }
                    }
                    DatePicker("Date", selection: $row.date)
                    TextField("Duration (min)", text: $minutes).keyboardType(.decimalPad).accessibilityIdentifier("minutesField")
                    TextField("Distance (km)", text: $km).keyboardType(.decimalPad).accessibilityIdentifier("distanceField")
                }
                Section("Optional readings") {
                    TextField("Active calories", text: $calories).keyboardType(.decimalPad)
                    TextField("Average heart rate (bpm)", text: $bpm).keyboardType(.decimalPad)
                    TextField("Notes", text: $row.note, axis: .vertical).lineLimit(2...4)
                }
            }.navigationTitle("Activity details").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save", action: submit).accessibilityIdentifier("saveWorkout")
                    }
                }.alert("Check the numbers and try again.", isPresented: $error) { Button("OK", role: .cancel) {} }
        }
    }
    private func submit() {
        guard let duration = parseNumber(minutes), km.isEmpty || parseNumber(km) != nil,
            calories.isEmpty || parseNumber(calories) != nil, bpm.isEmpty || parseNumber(bpm) != nil else { error = true; return }
        row.minutes = duration
        row.km = parseNumber(km) ?? 0
        row.calories = parseNumber(calories)
        row.bpm = parseNumber(bpm)
        do { try save(row); dismiss() } catch { self.error = true }
    }
}
