import React, { useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { color, serif } from "./theme";
import { Answers, formatUsPhoneInput } from "./onboarding";
import { conditionDocument, conditionDocuments, type ConditionDocId } from "./conditions";
import { uploadProfilePhoto } from "./photo";

/** Temporary display phone until live account phone is wired end-to-end. */
export const ACCOUNT_PHONE_DISPLAY = formatUsPhoneInput("4153193286");
const SUPPORT_EMAIL = "1111datesapp@gmail.com";

const HOW_IT_WORKS = [
  {
    heading: "Personality first",
    body: "You answer a private questionnaire. 11:11 uses those answers to find a strong one-to-one match for a shared dinner experience.",
  },
  {
    heading: "Blind dates, curated",
    body: "You join an event when you’re free. We pair people who opted in for that night—no endless swipe feed.",
  },
  {
    heading: "Details when it’s time",
    body: "You’ll see neighborhood and timing ahead of the date. Venue and partner name unlock closer to the experience.",
  },
];

type RowProps = {
  label: string;
  value?: string;
  icon?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
};

function Row({ label, value, icon, onPress, accessibilityLabel }: RowProps) {
  const content = (
    <View style={styles.rowInner}>
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
      {onPress ? <Text style={styles.chevron}>›</Text> : null}
    </View>
  );
  if (!onPress) {
    return <View style={styles.row}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {content}
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function IconPhone() {
  return <Text style={styles.iconGlyph}>☎</Text>;
}
function IconPerson() {
  return <Text style={styles.iconGlyph}>☺</Text>;
}
function IconDollar() {
  return <Text style={styles.iconGlyph}>$</Text>;
}
function IconCard() {
  return <Text style={styles.iconGlyph}>▭</Text>;
}
function IconBell() {
  return <Text style={styles.iconGlyph}>◎</Text>;
}
function IconChat() {
  return <Text style={styles.iconGlyph}>◌</Text>;
}
function IconHelp() {
  return <Text style={styles.iconGlyph}>?</Text>;
}
function IconPrivacy() {
  return <Text style={styles.iconGlyph}>✋</Text>;
}
function IconDoc() {
  return <Text style={styles.iconGlyph}>▤</Text>;
}

type Props = {
  visible: boolean;
  answers: Answers;
  onClose: () => void;
  onPatch: (patch: Partial<Answers>) => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
};

export function AccountScreen({
  visible,
  answers,
  onClose,
  onPatch,
  onLogout,
  onDeleteAccount,
}: Props) {
  const [docId, setDocId] = useState<ConditionDocId | null>(null);
  const [howOpen, setHowOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const openDoc = docId ? conditionDocument(docId) : null;

  const soon = (title: string) => {
    Alert.alert(title, "Coming soon — this will open here once billing and notifications ship.");
  };

  const choosePhoto = async () => {
    if (picking) return;
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled || !result.assets[0]) return;
      let uri = result.assets[0].uri;
      const url = await uploadProfilePhoto(uri).catch(() => null);
      if (url) uri = url;
      onPatch({ photoUri: uri });
    } catch {
      Alert.alert("Couldn’t open photos", "Please try again.");
    } finally {
      setPicking(false);
    }
  };

  const textUs = () => {
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("11:11 support")}`);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close account"
              onPress={onClose}
              hitSlop={12}
              style={styles.closeHit}
            >
              <Text style={styles.closeGlyph}>⌄</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.headerTitle}>account</Text>
            <View style={styles.closeHit} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Section title="info">
              <Row label="name" value={answers.name.trim() || "—"} icon={<IconPerson />} />
              <Row label="phone number" value={ACCOUNT_PHONE_DISPLAY} icon={<IconPhone />} />
              <Row
                label="photo"
                icon={
                  answers.photoUri ? (
                    <Image source={{ uri: answers.photoUri }} style={styles.thumb} />
                  ) : (
                    <View style={styles.thumbEmpty}><Text style={styles.iconGlyph}>＋</Text></View>
                  )
                }
                onPress={choosePhoto}
                accessibilityLabel={picking ? "Opening photos" : "Change photo"}
              />
            </Section>

            <Section title="settings">
              <Row label="manage my subscription" icon={<IconDollar />} onPress={() => soon("Subscription")} />
              <Row label="payment history" icon={<IconCard />} onPress={() => soon("Payment history")} />
              <Row label="notification preferences" icon={<IconBell />} onPress={() => soon("Notifications")} />
            </Section>

            <Section title="support">
              <Row
                label="text us"
                value={SUPPORT_EMAIL}
                icon={<IconChat />}
                onPress={textUs}
                accessibilityLabel={`Email support at ${SUPPORT_EMAIL}`}
              />
            </Section>

            <Section title="about">
              <Row label="how 11:11 works" icon={<IconHelp />} onPress={() => setHowOpen(true)} />
              <Row label="privacy policy" icon={<IconPrivacy />} onPress={() => setDocId("privacy")} />
              <Row label="terms of service" icon={<IconDoc />} onPress={() => setDocId("terms")} />
            </Section>

            <Section title="manage">
              <Row label="logout" onPress={onLogout} />
              <Row label="delete account" onPress={onDeleteAccount} />
            </Section>
          </ScrollView>

          <Modal visible={howOpen} animationType="slide" onRequestClose={() => setHowOpen(false)}>
            <SafeAreaProvider>
              <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
                <View style={styles.header}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setHowOpen(false)} style={styles.closeHit}>
                    <Text style={styles.backGlyph}>←</Text>
                  </Pressable>
                  <Text style={styles.headerTitle}>how it works</Text>
                  <View style={styles.closeHit} />
                </View>
                <ScrollView contentContainerStyle={styles.docScroll}>
                  <Text style={styles.docTitle}>How 11:11 works</Text>
                  {HOW_IT_WORKS.map((block) => (
                    <View key={block.heading} style={{ marginTop: 22 }}>
                      <Text style={styles.docHeading}>{block.heading}</Text>
                      <Text style={styles.docBody}>{block.body}</Text>
                    </View>
                  ))}
                </ScrollView>
              </SafeAreaView>
            </SafeAreaProvider>
          </Modal>

          <Modal visible={openDoc !== null} animationType="slide" onRequestClose={() => setDocId(null)}>
            <SafeAreaProvider>
              <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
                <View style={styles.header}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setDocId(null)} style={styles.closeHit}>
                    <Text style={styles.backGlyph}>←</Text>
                  </Pressable>
                  <Text style={styles.headerTitle}>{openDoc?.shortTitle.toLowerCase() ?? "legal"}</Text>
                  <View style={styles.closeHit} />
                </View>
                {openDoc ? (
                  <ScrollView contentContainerStyle={styles.docScroll}>
                    <Text style={styles.docTitle}>{openDoc.title}</Text>
                    <Text style={styles.docMeta}>Updated {openDoc.updated}</Text>
                    <View style={styles.chipRow}>
                      {conditionDocuments.map((doc) => (
                        <Pressable
                          key={doc.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: doc.id === openDoc.id }}
                          onPress={() => setDocId(doc.id)}
                          style={[styles.chip, doc.id === openDoc.id && styles.chipOn]}
                        >
                          <Text style={[styles.chipText, doc.id === openDoc.id && { color: color.ink }]}>
                            {doc.shortTitle}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    {openDoc.sections.map((section) => (
                      <View key={section.heading} style={{ marginTop: 22 }}>
                        <Text style={styles.docHeading}>{section.heading}</Text>
                        <Text style={styles.docBody}>{section.body}</Text>
                      </View>
                    ))}
                  </ScrollView>
                ) : null}
              </SafeAreaView>
            </SafeAreaProvider>
          </Modal>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  closeHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  closeGlyph: { color: color.ink, fontSize: 28, lineHeight: 32, marginTop: -6 },
  backGlyph: { color: color.ink, fontSize: 24, lineHeight: 28 },
  headerTitle: {
    fontFamily: serif,
    fontSize: 20,
    color: color.ink,
    textTransform: "lowercase",
  },
  scroll: { paddingHorizontal: 20, paddingBottom: 48, paddingTop: 8 },
  section: { marginBottom: 22 },
  sectionTitle: {
    fontFamily: serif,
    fontSize: 15,
    color: color.muted,
    textTransform: "lowercase",
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    overflow: "hidden",
  },
  row: {
    minHeight: 56,
    paddingHorizontal: 16,
    justifyContent: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  rowPressed: { opacity: 0.72 },
  rowInner: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconSlot: { width: 28, alignItems: "center", justifyContent: "center" },
  iconGlyph: { color: color.ink, fontSize: 16, lineHeight: 20 },
  rowLabel: { flex: 1, fontFamily: serif, fontSize: 17, color: color.ink, textTransform: "lowercase" },
  rowValue: {
    maxWidth: "46%",
    fontFamily: serif,
    fontSize: 15,
    color: color.muted,
    textAlign: "right",
  },
  chevron: { color: color.muted, fontSize: 22, marginLeft: 4, marginTop: -2 },
  thumb: { width: 28, height: 28, borderRadius: 14 },
  thumbEmpty: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: "center",
    justifyContent: "center",
  },
  docScroll: { paddingHorizontal: 24, paddingBottom: 48, paddingTop: 8 },
  docTitle: { fontFamily: serif, fontSize: 28, lineHeight: 34, color: color.ink },
  docMeta: { marginTop: 8, fontFamily: serif, fontSize: 14, color: color.muted },
  docHeading: { fontFamily: serif, fontSize: 17, color: color.accent, marginBottom: 8 },
  docBody: { fontFamily: serif, fontSize: 15, lineHeight: 23, color: color.ink },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 },
  chip: {
    borderWidth: 1,
    borderColor: color.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipOn: { backgroundColor: color.surface, borderColor: color.accent },
  chipText: { fontFamily: serif, fontSize: 13, color: color.muted },
});
