# VIP secondary button states

The VIP template uses the same secondary button as Home for its hero, FAQ, photo sections and First visit link. Webflow Designer supplies the base and photo variants, including the 20px glass treatment. The supporting calculator CTA owns its dark variant. The journey component keeps its directions link and its two native buttons so their destination, form association, pressed state and disabled state survive the styling change.

The old template CSS forced a transparent background on hover. A separate rule in the shared stylesheet removed glass from every descendant of the VIP page. Removing the template overrides and narrowing the original surface rule lets the components render their states from first paint. The remaining VIP surfaces retain their original flat appearance. This change adds no event listeners or page-specific hover rules.

For review, compare the Home Explore treatments, About us and Explore our awards controls with the corresponding light, photo and dark VIP actions. Check keyboard focus, pressed feedback and the inactive journey buttons. Each campaign keeps its own sub-hero heading above the review badge. The former second review heading is no longer in the shared VIP template.

The starting runtime revision was `910883a0d84ca8ca430bf3df8f766d47974afd39`. To roll the stylesheet back, restore the previous pinned Webflow head and footer together. Template code, the retired heading and native component edits have a separate Webflow rollback.
