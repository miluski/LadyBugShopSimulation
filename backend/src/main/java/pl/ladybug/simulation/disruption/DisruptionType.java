package pl.ladybug.simulation.disruption;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public enum DisruptionType {

    REGISTER_FAILURE("Awaria kasy", 8, 15, false),
    SCAN_FAILURE("Brak możliwości zeskanowania towaru", 1, 3, true),
    ALCOHOL_APPROVAL("Blokada – zatwierdzenie zakupu alkoholu/energetyka", 1, 4, true),
    BREAD_CODE_INQUIRY("Zapytanie o kod produktu (pieczywo)", 1, 3, true),
    NO_CHANGE("Brak reszty do wydania", 2, 6, false),
    TERMINAL_FAILURE("Niedziałający terminal płatniczy", 5, 12, false),
    PRICE_CHECK("Sprawdzenie ceny towaru", 1, 4, true),
    EMPLOYEE_ASSISTANCE("Konieczna pomoc pracownika", 2, 5, true),
    CARD_DECLINED("Odmowa autoryzacji karty", 1, 4, false),
    COUPON_ISSUE("Problem z kuponem/bonetem rabatowym", 1, 2, true),
    WEIGHT_DISCREPANCY("Niezgodność wagi towaru na wadze", 1, 4, true),
    AGE_VERIFICATION_TOBACCO("Weryfikacja wieku przy zakupie tytoniu", 1, 3, true),
    SECURITY_TAG("Nieusunięty znacznik ochronny EAS", 2, 5, false),
    ITEM_NOT_IN_SYSTEM("Brak produktu w systemie kasowym", 1, 4, false),
    PRINTER_JAM("Zacięcie drukarki paragonów", 2, 7, false),
    LOYALTY_CARD_ERROR("Błąd karty lojalnościowej / aplikacji Moja Biedronka", 1, 2, true);

    private final String polishLabel;
    private final int minDurationMin;
    private final int maxDurationMin;
    private final boolean selfServiceOnly;
}
