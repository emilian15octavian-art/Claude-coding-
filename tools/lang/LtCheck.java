import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.languagetool.*;
import org.languagetool.rules.*;

/** LanguageTool on tab-separated input: lang TAB id TAB text (\n written as \\n). Prints one line per finding. See tools/lang/README.md */
public class LtCheck {
  public static void main(String[] a) throws Exception {
    Map<String, JLanguageTool> tools = new HashMap<>();
    Map<String, String> code = Map.of("en", "en-GB", "de", "de-DE", "pl", "pl-PL", "ro", "ro-RO", "ru", "ru-RU", "el", "el-GR");
    // Off: rules about typography we choose ourselves, and capital letters after names
    Set<String> off = new HashSet<>(Arrays.asList("WHITESPACE_RULE", "UPPERCASE_SENTENCE_START", "FRENCH_WHITESPACE", "APOS_TYP", "UNPAIRED_BRACKETS", "COMMA_PARENTHESIS_WHITESPACE", "DE_CASE", "APOS_ARE"));
    java.io.PrintStream out = new java.io.PrintStream(System.out, true, StandardCharsets.UTF_8);
    int n = 0;
    for (String line : Files.readAllLines(Path.of(a[0]), StandardCharsets.UTF_8)) {
      String[] p = line.split("\t", 3);
      if (p.length < 3) continue;
      JLanguageTool lt = tools.computeIfAbsent(p[0], l -> new JLanguageTool(Languages.getLanguageForShortCode(code.getOrDefault(l, l))));
      String text = p[2].replace("\\n", "\n");
      for (RuleMatch m : lt.check(text)) {
        if (off.contains(m.getRule().getId())) continue;
        n++;
        String w = text.substring(m.getFromPos(), m.getToPos()).replace("\n", " ");
        List<String> s = m.getSuggestedReplacements();
        out.println(p[0] + "\t" + p[1] + "\t" + m.getRule().getId() + "\t[" + w + "]\t" + m.getMessage().replaceAll("\\s+", " ") + "\t" + s.subList(0, Math.min(3, s.size())));
      }
    }
    out.println("findings: " + n);
  }
}
