# Objective

A human reviewer (Thắng) read the Vietnamese admin wording when approving pull request #290 and gave four optional improvements. This small follow-up applies them exactly as he wrote them.

1. arrayMaxSize: "có tối đa 50 mục" states a fact instead of a limit. Use "chỉ được có tối đa 50 mục".
2. isCalendarDate: "phải là một ngày viết dạng YYYY-MM-DD" becomes "phải là ngày theo định dạng YYYY-MM-DD".
3. isIn with each: "Mỗi giá trị của … phải là một trong các giá trị: …" repeats "giá trị". Use "… phải thuộc: 1, 2, 3".
4. isUrl with the label "Liên kết thông báo (https)": "… phải là một liên kết https://" repeats the word. Use "phải là địa chỉ https://".

Not taken here: showing option labels instead of raw codes for isIn (the forms use radios and selects, so an administrator can hardly reach that sentence).
